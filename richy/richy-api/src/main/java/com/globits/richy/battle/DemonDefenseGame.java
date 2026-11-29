package com.globits.richy.battle;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.UUID;

/** Server-authoritative simulation. Call under the containing room's lock. */
public final class DemonDefenseGame {
    public static final long WAVE_MS = 30000L;
    public static final double DANGER_PROGRESS = 0.75D;
    public static final int BREAK_STREAK_DEDUCTION = 5;
    private static final int WRONG_ANSWER_STREAK_DEDUCTION = 15;
    private static final int BAG_CHANCE_PERCENT = 20;
    public static final int BAG_CHOICES = 3;
    private static final long TEMPORARY_GUN_MS = 20000L;
    private static final int LIGHTNING_DAMAGE = 5;
    /** While a demon is past the danger line, 30% of bags hold the Angel Scepter: 50 damage to the nearest demons. */
    public static final int ANGEL_SCEPTER_DANGER_PERCENT = 30;
    public static final int ANGEL_SCEPTER_DAMAGE = 50;
    /**
     * Levels are shared by the room. Each level every team gets a fixed wave: this many demons per active member
     * (from level 2 the wave ends with one boss). When every living team has cleared its wave, the room levels up.
     */
    public static final int DEMONS_PER_MEMBER_PER_LEVEL = 5;
    /** Breather between clearing a level and the first demon of the next wave. */
    public static final long LEVEL_START_DELAY_MS = 3000L;
    private static final int BOSS_INITIAL_POINTS = 10;
    /** Each boss has more health than the team's previous one: +2, or +5 from level 10. */
    private static final int BOSS_POINTS_INCREMENT = 2;
    public static final int BOSS_LATE_LEVEL = 10;
    private static final int BOSS_LATE_POINTS_INCREMENT = 5;
    /** Demons no longer speed up with level; they get tougher instead. */
    public static final long DEMON_TRAVEL_MS = 26000L;
    // One demon every 8.572 s per member (2/3 of the 5.715 s rate, 4/3 of the original 11.43 s).
    public static final long BASE_SPAWN_INTERVAL_MS = 8572L;
    public static final long MIN_SPAWN_INTERVAL_MS = 387L;
    private final long startedAt;
    private long stoppedAt;
    private long nextShotId;
    /** Room level: every team plays the same level, each with its own wave of demons. */
    private int level = 1;
    private final Map<Integer, TeamState> teams = new LinkedHashMap<Integer, TeamState>();
    private final Map<String, PlayerProgress> players = new LinkedHashMap<String, PlayerProgress>();

    public DemonDefenseGame(long startedAt, Map<Integer, Integer> members) {
        this.startedAt = startedAt;
        for (Map.Entry<Integer, Integer> entry : members.entrySet()) {
            if (entry.getValue() > 0) {
                teams.put(entry.getKey(), new TeamState(entry.getKey(), entry.getValue(), startedAt));
            }
        }
    }

    public static int bulletsForStreak(int streak) { return Math.max(1, streak / 10); }
    public static int breakStreak(int streak) { return Math.max(0, streak - BREAK_STREAK_DEDUCTION); }
    public static int wrongAnswerStreak(int streak) { return Math.max(0, streak - WRONG_ANSWER_STREAK_DEDUCTION); }
    public int minimumBulletsForPlayer(String username) {
        PlayerProgress player = players.get(username);
        return player == null ? 1 : player.bulletFloor;
    }
    public int bulletsForPlayer(String username, int streak) {
        return Math.max(minimumBulletsForPlayer(username), bulletsForStreak(streak));
    }
    public int minimumBulletsForPlayer(String username, boolean carry) {
        PlayerProgress player = players.get(username);
        return minimumBulletsForPlayer(username) * (carry ? 2 : 1) + (player == null ? 0 : player.permanentGuns);
    }
    public int bulletsForPlayer(String username, int streak, long now, boolean carry) {
        PlayerProgress player = players.get(username);
        int bullets = bulletsForPlayer(username, streak) * (carry ? 2 : 1);
        if (player != null) {
            bullets += player.permanentGuns;
            for (long endsAt : player.temporaryGuns) {
                if (endsAt > now) { bullets++; }
            }
        }
        return bullets;
    }
    public long gunBoostUntil(String username) {
        PlayerProgress player = players.get(username);
        return player == null || player.temporaryGuns.isEmpty() ? 0L
                : player.temporaryGuns.get(player.temporaryGuns.size() - 1);
    }

    public void rollBag(String username, Random random) {
        PlayerProgress player = players.get(username);
        if (player == null || stoppedAt > 0L || isEliminated(player.teamNumber) || random.nextInt(100) >= BAG_CHANCE_PERCENT) {
            return;
        }
        if (player.bagCount++ == 0) { player.bagId = UUID.randomUUID().toString(); }
        player.bagVersion++;
    }

    public BagState bagForPlayer(String username) {
        PlayerProgress player = players.get(username);
        return player == null ? null : new BagState(player);
    }

    public BagReward openBag(String username, String bagId, int choice, long now, Random random) {
        advance(now);
        PlayerProgress player = players.get(username);
        if (player == null || stoppedAt > 0L || isEliminated(player.teamNumber) || player.bagCount == 0 ||
                choice < 1 || choice > BAG_CHOICES || !player.bagId.equals(bagId)) {
            return null;
        }

        int roll = random.nextInt(100);
        BagPrize prize;
        ShotResult strike = null;
        TeamState team = teams.get(player.teamNumber);
        boolean danger = team != null && inDanger(team, now);
        if (danger) {
            if (roll < ANGEL_SCEPTER_DANGER_PERCENT) {
                player.lastBagReward = new BagReward(bagId, choice, BagPrize.ANGEL_SCEPTER,
                        fire(team, username, ANGEL_SCEPTER_DAMAGE, now, true, true));
                team.holyAt = now; team.holyUsername = username;
                player.bagId = --player.bagCount > 0 ? UUID.randomUUID().toString() : null;
                player.bagVersion++;
                return player.lastBagReward;
            }
            // The other 70% keeps the usual prize proportions.
            roll = (roll - ANGEL_SCEPTER_DANGER_PERCENT) * 100 / (100 - ANGEL_SCEPTER_DANGER_PERCENT);
        }
        if (roll < 20) {
            prize = BagPrize.PERMANENT_GUN;
            player.permanentGuns++;
        } else if (roll < 50) {
            prize = BagPrize.TEMPORARY_GUN;
            player.temporaryGuns.removeIf(endsAt -> endsAt <= now);
            player.temporaryGuns.add(now + TEMPORARY_GUN_MS);
        } else if (roll < 90) {
            prize = BagPrize.LIGHTNING;
            strike = fire(teams.get(player.teamNumber), username, LIGHTNING_DAMAGE, now, true);
        } else {
            prize = BagPrize.EMPTY;
        }

        player.lastBagReward = new BagReward(bagId, choice, prize, strike);
        player.bagId = --player.bagCount > 0 ? UUID.randomUUID().toString() : null;
        player.bagVersion++;
        return player.lastBagReward;
    }

    public void updatePlayerStreak(String username, int streak) {
        if (username == null) { return; }
        PlayerProgress player = players.get(username);
        if (player == null) { player = new PlayerProgress(); players.put(username, player); }
        player.streak = Math.max(0, streak);
    }

    /** Roster changes affect future spawns, never existing enemies, points, or eliminated teams. */
    public void syncPlayers(Map<String, Integer> playerTeams, Map<String, Integer> streaks, long now) {
        syncPlayers(playerTeams, playerTeams.keySet(), streaks, now);
    }

    /**
     * @param active players who count as present (connected, or offline only briefly). Demons spawn and lane
     *               targets scale by the active count, so a disconnected student no longer brings extra demons;
     *               a team is only eliminated when nobody is left on its roster at all.
     */
    public void syncPlayers(Map<String, Integer> playerTeams, Set<String> active, Map<String, Integer> streaks, long now) {
        advance(now);
        if (stoppedAt > 0L) { return; }
        Map<Integer, Integer> rosterCounts = new LinkedHashMap<Integer, Integer>();
        Map<Integer, Integer> activeCounts = new LinkedHashMap<Integer, Integer>();
        for (Map.Entry<String, Integer> entry : playerTeams.entrySet()) {
            Integer number = entry.getValue();
            if (number == null || number < 1) { continue; }
            Integer count = rosterCounts.get(number); rosterCounts.put(number, count == null ? 1 : count + 1);
            if (active.contains(entry.getKey())) {
                Integer present = activeCounts.get(number); activeCounts.put(number, present == null ? 1 : present + 1);
            }
            updatePlayerStreak(entry.getKey(), streaks.containsKey(entry.getKey()) ? streaks.get(entry.getKey()) : 0);
            players.get(entry.getKey()).teamNumber = number;
        }
        players.keySet().retainAll(playerTeams.keySet());
        for (TeamState team : teams.values()) {
            int roster = rosterCounts.containsKey(team.number) ? rosterCounts.get(team.number) : 0;
            int present = activeCounts.containsKey(team.number) ? activeCounts.get(team.number) : 0;
            if (roster == 0 && team.eliminatedAt == 0L) { team.eliminatedAt = now; }
            if (present != team.memberCount) {
                team.setMemberCount(present, now);
                // The wave size is fixed for the level; only the rhythm of what is left follows the roster.
                if (team.eliminatedAt == 0L && present > 0 && waveSpawning(team)) {
                    team.nextSpawnAt = now + spawnInterval(team, now);
                }
            }
        }
        for (Map.Entry<Integer, Integer> entry : rosterCounts.entrySet()) {
            if (!teams.containsKey(entry.getKey())) {
                Integer present = activeCounts.get(entry.getKey());
                teams.put(entry.getKey(), new TeamState(entry.getKey(), present == null ? 0 : present, now));
            }
        }
        if (livingTeams() <= 1 && teams.size() >= 2) { stoppedAt = now; }
        completeLevelIfCleared(now);
    }

    // ===== Waves: a fixed number of demons per team per level =====
    private boolean waveHasBoss() { return level >= 2; }
    /** From level 10 a second boss joins the wave once the team has killed more than half of it. */
    private boolean waveHasMidBoss() { return level >= BOSS_LATE_LEVEL; }
    private int waveBosses() { return (waveHasBoss() ? 1 : 0) + (waveHasMidBoss() ? 1 : 0); }
    private int waveTotal(TeamState team) { return team.waveQuota + waveBosses(); }
    /** Still has timed arrivals left: normal demons, then this level's closing boss. */
    private boolean waveSpawning(TeamState team) {
        return team.waveSpawned < team.waveQuota || (waveHasBoss() && !team.waveBossSpawned);
    }
    private boolean midBossPending(TeamState team) { return waveHasMidBoss() && !team.waveMidBossSpawned; }
    private boolean waveCleared(TeamState team) {
        return !waveSpawning(team) && !midBossPending(team) && team.demons.isEmpty();
    }
    /** Brings in the mid-wave boss when the team passes 50% of its wave (or has nothing else left to fight). */
    private void maybeSpawnMidBoss(TeamState team, long now) {
        if (team.eliminatedAt > 0L || !midBossPending(team)) { return; }
        boolean pastHalf = team.waveKills * 2 > waveTotal(team);
        boolean nothingElse = !waveSpawning(team) && team.demons.isEmpty();
        if (pastHalf || nothingElse) {
            team.waveMidBossSpawned = true;
            spawnBoss(team, now);
        }
    }
    private void startWave(TeamState team, long now) {
        team.waveQuota = DEMONS_PER_MEMBER_PER_LEVEL * Math.max(1, team.memberCount);
        team.waveSpawned = 0; team.waveKills = 0; team.waveBossSpawned = false; team.waveMidBossSpawned = false;
        team.levelPoints = 0;
        team.nextSpawnAt = now + LEVEL_START_DELAY_MS;
    }
    /**
     * When every living team that has players present has cleared its wave, the whole room moves to the next
     * level together; teams that finished early wait (and can still win blind bags by answering).
     */
    private void completeLevelIfCleared(long now) {
        if (stoppedAt > 0L) { return; }
        boolean counted = false;
        for (TeamState team : teams.values()) {
            if (team.eliminatedAt > 0L || team.memberCount == 0) { continue; }
            if (!waveCleared(team)) { return; }
            counted = true;
        }
        if (!counted) { return; }
        level++;
        for (TeamState team : teams.values()) {
            if (team.eliminatedAt == 0L) { startWave(team, now); }
        }
        // Checkpoint every player's current shot count, as before.
        for (PlayerProgress player : players.values()) {
            player.bulletFloor = Math.max(player.bulletFloor, bulletsForStreak(player.streak));
        }
    }
    public boolean containsTeam(int number) { return teams.containsKey(number); }
    public boolean isEliminated(int number) {
        TeamState team = teams.get(number);
        return team == null || team.eliminatedAt > 0L;
    }

    /** Absolute timestamps make deaths independent of timer/network frequency. */
    public void advance(long now) {
        if (stoppedAt > 0L) { return; }
        for (TeamState team : teams.values()) {
            if (team.eliminatedAt > 0L) { continue; }
            while (team.nextSpawnAt <= now) {
                long at = team.nextSpawnAt;
                if (firstCollision(team) <= at) { break; }
                long offset = Math.max(0L, at - startedAt);
                long phase = offset % WAVE_MS;
                if (team.memberCount == 0) { team.nextSpawnAt = now + BASE_SPAWN_INTERVAL_MS; break; }
                if (!waveSpawning(team)) { team.nextSpawnAt = Long.MAX_VALUE; break; }
                if (team.waveSpawned >= team.waveQuota) {
                    // The wave's last arrival is this level's boss.
                    spawnBoss(team, at);
                    team.waveBossSpawned = true;
                    team.nextSpawnAt = Long.MAX_VALUE;
                    break;
                }
                long interval = spawnInterval(team, at);
                if (phase >= 27000L) {
                    team.nextSpawnAt = startedAt + (offset / WAVE_MS + 1L) * WAVE_MS;
                    continue;
                }
                spawnBatch(team, at);
                team.waveSpawned++;
                team.nextSpawnAt = at + Math.max(MIN_SPAWN_INTERVAL_MS, interval);
                if (phase < 23000L) {
                    team.nextSpawnAt = Math.min(team.nextSpawnAt,
                            startedAt + (offset / WAVE_MS) * WAVE_MS + 23000L);
                }
                // A delayed tick must not create enemies after this team's first collision.
                long collision = firstCollision(team);
                if (team.nextSpawnAt > collision && collision <= now) { break; }
            }
            long collision = firstCollision(team);
            if (collision <= now) { team.eliminatedAt = collision; }
            maybeSpawnMidBoss(team, now);
            while (!team.shots.isEmpty() && team.shots.get(0).at < now - 2500L) {
                team.shots.remove(0);
            }
        }
        // Settle every collision in this tick before declaring a winner (simultaneous losses tie).
        if (livingTeams() <= 1 && teams.size() >= 2) { stoppedAt = now; }
        // An elimination can leave only cleared teams: move on.
        completeLevelIfCleared(now);
    }

    private long spawnInterval(TeamState team, long at) {
        long interval = Math.max(MIN_SPAWN_INTERVAL_MS, BASE_SPAWN_INTERVAL_MS / Math.max(1, team.memberCount));
        long phase = Math.max(0L, at - startedAt) % WAVE_MS;
        return phase >= 23000L && phase < 27000L ? Math.max(MIN_SPAWN_INTERVAL_MS, interval / 2L) : interval;
    }

    /** Extra health every normal demon gets at the current level (level 1: +0, level 4: +3). */
    public static int healthBonusForLevel(int value) { return Math.max(0, value - 1); }

    /**
     * Each team eliminated so far doubles the health of demons that enter afterwards (x2, x4, …) so the
     * remaining teams finish the match sooner. Demons already on the field keep their health.
     */
    private int healthMultiplier(long at) {
        int eliminated = 0;
        for (TeamState team : teams.values()) {
            if (team.eliminatedAt > 0L && team.eliminatedAt <= at) { eliminated++; }
        }
        return 1 << Math.min(eliminated, 6);
    }

    /**
     * Team size relative to the average living team. Spawns are already per member, so scaling the
     * level target, boss cadence and boss health by this keeps unequal teams equally challenged.
     */
    private double teamScale(TeamState team) {
        int living = 0, members = 0;
        for (TeamState other : teams.values()) {
            if (other.eliminatedAt == 0L && other.memberCount > 0) { living++; members += other.memberCount; }
        }
        if (living == 0 || team.memberCount <= 0) { return 1D; }
        return team.memberCount / (members / (double) living);
    }
    private static int scaled(int value, double scale) { return Math.max(1, (int) Math.round(value * scale)); }
    /**
     * Base health (before team-size scaling) of this team's bosses on the current level: 10 at first, then +2 per
     * level (+5 per level from level 10). Every boss on the same level has the same health; only levelling up adds.
     */
    private int nextBossBase(TeamState team) {
        if (team.lastBossBase <= 0) { return BOSS_INITIAL_POINTS; }
        if (team.lastBossLevel == level) { return team.lastBossBase; }
        return team.lastBossBase + (level >= BOSS_LATE_LEVEL ? BOSS_LATE_POINTS_INCREMENT : BOSS_POINTS_INCREMENT);
    }
    private int nextBossHealth(TeamState team, long at) {
        return scaled(nextBossBase(team), teamScale(team)) * healthMultiplier(at);
    }

    /** One demon per batch: higher levels unlock tougher kinds and add health instead of more/faster demons. */
    private void spawnBatch(TeamState team, long at) {
        long batch = ++team.spawnBatches;
        int kind = 1 + (int) (batch % Math.min(3, level));
        long id = ++team.nextDemonId;
        boolean fast = kind == 1 && id % 7L == 0L;
        long travelMs = fast ? DEMON_TRAVEL_MS * 2L / 3L : DEMON_TRAVEL_MS;
        team.demons.add(new Enemy(id, at, at + travelMs, fast, kind,
                (kind + healthBonusForLevel(level)) * healthMultiplier(at), false));
    }

    private void spawnBoss(TeamState team, long now) {
        int health = nextBossHealth(team, now);
        team.lastBossBase = nextBossBase(team);
        team.lastBossLevel = level;
        team.bossCount++;
        team.demons.add(new Enemy(++team.nextDemonId, now, now + DEMON_TRAVEL_MS, false, 3, health, true));
    }

    private long firstCollision(TeamState team) {
        long at = Long.MAX_VALUE;
        for (Enemy enemy : team.demons) { at = Math.min(at, enemy.arrivesAt); }
        return at;
    }

    public ShotResult shoot(int number, String username, int streak, long now) {
        return shoot(number, username, streak, now, false);
    }

    public ShotResult shoot(int number, String username, int streak, long now, boolean carry) {
        advance(now);
        TeamState team = teams.get(number);
        updatePlayerStreak(username, streak);
        if (username != null) { players.get(username).teamNumber = number; }
        if (team == null || team.eliminatedAt > 0L || stoppedAt > 0L) {
            return new ShotResult(0, 0, 0, 0, false);
        }
        return fire(team, username, bulletsForPlayer(username, streak, now, carry), now, false);
    }

    private static boolean inDanger(TeamState team, long now) {
        for (Enemy enemy : team.demons) { if (enemy.progress(now) >= DANGER_PROGRESS) { return true; } }
        return false;
    }

    private ShotResult fire(TeamState team, String username, int bullets, long now, boolean lightning) {
        return fire(team, username, bullets, now, lightning, false);
    }

    /** lightning: each strike deals as much of the remaining damage as the target has health. holy: Angel Scepter look. */
    private ShotResult fire(TeamState team, String username, int bullets, long now, boolean lightning, boolean holy) {
        int hits = 0, kills = 0, points = 0;
        boolean rescued = false;
        int remaining = bullets;
        while (remaining > 0) {
            Enemy nearest = null;
            for (Enemy enemy : team.demons) {
                if (nearest == null || enemy.progress(now) > nearest.progress(now) ||
                        (enemy.progress(now) == nearest.progress(now) && enemy.id < nearest.id)) {
                    nearest = enemy;
                }
            }
            double progress = nearest == null ? 0D : nearest.progress(now);
            if (nearest != null || remaining == bullets || !lightning) {
                team.shots.add(new Shot(++nextShotId, username, progress, now, nearest != null, lightning, holy));
            }
            if (nearest == null) {
                if (lightning) { break; }
                remaining--;
                continue;
            }
            int damage = lightning ? Math.min(remaining, nearest.health) : 1;
            remaining -= damage;
            hits += damage;
            nearest.health -= damage;
            if (nearest.health == 0) {
                rescued |= progress >= DANGER_PROGRESS;
                team.demons.remove(nearest);
                kills++;
                points += nearest.points;
            }
        }
        team.kills += kills;
        team.waveKills += kills;
        team.points += points;
        team.levelPoints += points;
        // Spawned after this shot's damage, so spare bullets never hit the new boss.
        maybeSpawnMidBoss(team, now);
        if (rescued) {
            team.rescues++;
            team.rescueUsername = username;
            team.rescueAt = now;
        }
        completeLevelIfCleared(now);
        return new ShotResult(bullets, hits, kills, points, rescued);
    }

    public int livingTeams() {
        int count = 0;
        for (TeamState team : teams.values()) { if (team.eliminatedAt == 0L) { count++; } }
        return count;
    }
    public boolean isFinished() { return stoppedAt > 0L; }
    public void stop(long now) { advance(now); if (stoppedAt == 0L) { stoppedAt = now; } }

    public Snapshot snapshot(long now, boolean includeArena) { return snapshot(now, includeArena, 0); }

    public int redistributeTeamScores(long now, boolean apply) {
        Map<Integer, Double> scores = new LinkedHashMap<>();
        for (TeamState team : rankedTeams(now)) {
            if (team.eliminatedAt == 0L) { scores.put(team.number, (double) team.points); }
        }
        Map<Integer, Integer> changes = BattleScoreRedistribution.calculate(scores);
        if (apply) {
            changes.forEach((number, delta) -> teams.get(number).points += delta);
        }
        return BattleScoreRedistribution.transferredPoints(changes);
    }

    private List<TeamState> rankedTeams(long at) {
        List<TeamState> ranked = new ArrayList<>(teams.values());
        ranked.sort((a, b) -> compareResults(a, b, at));
        return ranked;
    }

    /**
     * @param viewerLane a student's own team: only that lane's demon positions are added (for the faint
     *                   background on their screen). Other lanes and shot animations stay host-only.
     */
    public Snapshot snapshot(long now, boolean includeArena, int viewerLane) {
        final long at = stoppedAt > 0L ? stoppedAt : now;
        List<TeamState> ranked = rankedTeams(at);
        List<Team> result = new ArrayList<Team>();
        int rank = 0;
        TeamState previous = null;
        for (int index = 0; index < ranked.size(); index++) {
            TeamState team = ranked.get(index);
            if (previous == null || compareResults(previous, team, at) != 0) { rank = index + 1; }
            result.add(new Team(team, new LaneRules(team, at), at, startedAt, rank, includeArena,
                    includeArena || (viewerLane > 0 && team.number == viewerLane)));
            previous = team;
        }
        long offset = Math.max(0L, at - startedAt), phaseMs = offset % WAVE_MS;
        String phase = phaseMs >= 27000L ? "REST" : phaseMs >= 23000L ? "HORDE" :
                phaseMs >= 20000L ? "WARNING" : "NORMAL";
        return new Snapshot(startedAt, at, (int) (offset / WAVE_MS) + 1, level, healthMultiplier(at), phase,
                "WARNING".equals(phase) ? (int) ((23000L - phaseMs + 999L) / 1000L) : 0,
                result, stoppedAt > 0L);
    }

    /** Per-lane numbers that depend on the whole roster, computed once per snapshot. */
    private final class LaneRules {
        final int level, waveTotal, waveKills, waveBosses, nextBossHealth;
        final boolean waveHasBoss, waveCleared;
        final double averageMembers;
        LaneRules(TeamState team, long at) {
            level = DemonDefenseGame.this.level;
            waveTotal = waveTotal(team);
            waveKills = Math.min(team.waveKills, waveTotal);
            waveHasBoss = waveHasBoss();
            waveBosses = waveBosses();
            waveCleared = team.eliminatedAt == 0L && waveCleared(team);
            nextBossHealth = nextBossHealth(team, at);
            averageMembers = team.averageMembers(at);
        }
    }

    private static int compareResults(TeamState a, TeamState b, long at) {
        if ((a.eliminatedAt == 0L) != (b.eliminatedAt == 0L)) { return a.eliminatedAt == 0L ? -1 : 1; }
        if (a.eliminatedAt > 0L || b.eliminatedAt > 0L) {
            return Long.compare(b.eliminatedAt, a.eliminatedAt);
        }
        // At the time limit, compare points per member, using each team's average size over the match so a
        // late join, a move or a disconnect near the end cannot swing the result.
        return Double.compare(b.points * a.averageMembers(at), a.points * b.averageMembers(at));
    }

    private static final class TeamState {
        final int number;
        int memberCount;
        long nextSpawnAt, nextDemonId, eliminatedAt, rescueAt, spawnBatches, holyAt;
        int kills, points, levelPoints, rescues, bossCount, lastBossBase, lastBossLevel;
        // This level's wave: how many normal demons it holds, how many have entered, how many died.
        int waveQuota, waveSpawned, waveKills;
        boolean waveBossSpawned, waveMidBossSpawned;
        String rescueUsername, holyUsername;
        // Member-milliseconds since the team joined, for the time-averaged team size.
        final long joinedAt;
        long memberSince, memberMillis;
        final List<Enemy> demons = new ArrayList<Enemy>();
        final List<Shot> shots = new ArrayList<Shot>();
        TeamState(int number, int memberCount, long at) {
            this.number = number; this.memberCount = memberCount; this.nextSpawnAt = at + 3000L;
            this.joinedAt = at; this.memberSince = at;
            this.waveQuota = DEMONS_PER_MEMBER_PER_LEVEL * Math.max(1, memberCount);
        }
        void setMemberCount(int count, long now) {
            memberMillis += (long) memberCount * Math.max(0L, now - memberSince);
            memberSince = Math.max(memberSince, now);
            memberCount = count;
        }
        /** Average active members from joining until {@code at}; at least 1 so scores stay comparable. */
        double averageMembers(long at) {
            long elapsed = at - joinedAt;
            if (elapsed <= 0L) { return Math.max(1, memberCount); }
            double total = memberMillis + (double) memberCount * Math.max(0L, at - memberSince);
            return Math.max(1D, total / elapsed);
        }
    }
    private static final class PlayerProgress {
        int teamNumber, streak, bulletFloor = 1, permanentGuns, bagCount;
        long bagVersion;
        String bagId;
        BagReward lastBagReward;
        final List<Long> temporaryGuns = new ArrayList<>();
    }
    private static final class Enemy {
        final long id, spawnedAt, arrivesAt;
        final boolean fast, tough, boss;
        /** kind 1 NGU, 2 RẤT NGU, 3 SIÊU NGU (sprite/label); points always equal max health. */
        final int kind, points;
        int health;
        /** Plain enemy whose kind follows its health (kept for tests that seed lanes directly). */
        Enemy(long id, long spawnedAt, long arrivesAt, boolean fast, int points) {
            this(id, spawnedAt, arrivesAt, fast, Math.max(1, Math.min(3, points)), points, false);
        }
        Enemy(long id, long spawnedAt, long arrivesAt, boolean fast, int kind, int health, boolean boss) {
            this.id = id; this.spawnedAt = spawnedAt; this.arrivesAt = arrivesAt; this.fast = fast;
            this.kind = kind; this.points = health; this.tough = kind > 1; this.health = health; this.boss = boss;
        }
        double progress(long now) { return Math.max(0D, Math.min(1D, (double) (now - spawnedAt) / (arrivesAt - spawnedAt))); }
    }

    // Immutable public fields are serialized by Jackson; no question/answer/private state here.
    public static final class Snapshot {
        public final long startedAt, snapshotAt;
        public final double dangerProgress = DANGER_PROGRESS;
        public final int wave, level, warningSeconds, demonHealthBonus;
        /** 1, or 2/4/… after teams were eliminated: health factor for demons entering from now on. */
        public final int demonHealthMultiplier;
        public final String phase;
        public final List<Team> teams;
        public final boolean finished;
        Snapshot(long startedAt, long snapshotAt, int wave, int level, int demonHealthMultiplier, String phase, int warningSeconds, List<Team> teams, boolean finished) {
            this.startedAt = startedAt; this.snapshotAt = snapshotAt; this.wave = wave; this.phase = phase;
            this.warningSeconds = warningSeconds; this.teams = teams; this.finished = finished;
            this.level = level; this.demonHealthBonus = healthBonusForLevel(level);
            this.demonHealthMultiplier = demonHealthMultiplier;
        }
    }
    public static final class Team {
        public final int number, memberCount, kills, points, levelPoints, rescues, rank;
        /** This lane's own level, target (scaled by team size) and boss countdown; sent to students too. */
        public final int level, demonHealthBonus, nextBossHealth, bossCount;
        /** This level's wave: total demons (incl. the boss from level 2), how many died, and whether it is done. */
        public final int waveTotal, waveKills;
        /** Bosses in this level's wave: 0 (level 1), 1 closing boss, or 2 from level 10 (one at 50%). */
        public final int waveBosses;
        public final boolean waveHasBoss, waveCleared;
        /** Time-averaged active members, used for points per member at the time limit. */
        public final double averageMembers;
        public final boolean bossActive;
        public final long eliminatedAt, rescueAt, survivedMs;
        /** Last Angel Scepter strike in this lane (game time) and who used it; drives the effect on every screen. */
        public final long holyAt;
        public final String rescueUsername, holyUsername;
        public final boolean danger;
        public final double nearestDemonProgress, nearestDemonSpeed;
        public final List<Demon> demons = new ArrayList<Demon>();
        public final List<Shot> shots;
        Team(TeamState state, LaneRules rules, long at, long startedAt, int rank, boolean includeArena, boolean includeDemons) {
            number = state.number; memberCount = state.memberCount; kills = state.kills; rescues = state.rescues;
            points = state.points; levelPoints = state.levelPoints;
            level = rules.level; demonHealthBonus = healthBonusForLevel(rules.level);
            waveTotal = rules.waveTotal; waveKills = rules.waveKills;
            waveHasBoss = rules.waveHasBoss; waveCleared = rules.waveCleared; waveBosses = rules.waveBosses;
            nextBossHealth = rules.nextBossHealth; bossCount = state.bossCount;
            averageMembers = Math.round(rules.averageMembers * 100D) / 100D;
            boolean anyBoss = false;
            for (Enemy enemy : state.demons) { anyBoss |= enemy.boss; }
            bossActive = anyBoss;
            eliminatedAt = state.eliminatedAt; rescueAt = state.rescueAt; rescueUsername = state.rescueUsername;
            holyAt = state.holyAt; holyUsername = state.holyUsername;
            this.rank = rank;
            survivedMs = Math.max(0L, (eliminatedAt > 0L ? eliminatedAt : at) - startedAt);
            boolean inDanger = false;
            double nearestProgress = 0D, nearestSpeed = 0D;
            for (Enemy enemy : state.demons) {
                double progress = enemy.progress(at);
                double speed = 1D / (enemy.arrivesAt - enemy.spawnedAt);
                inDanger |= progress >= DANGER_PROGRESS;
                if (progress > nearestProgress || (progress == nearestProgress && speed > nearestSpeed)) {
                    nearestProgress = progress; nearestSpeed = speed;
                }
                if (includeDemons) { demons.add(new Demon(enemy, at)); }
            }
            nearestDemonProgress = nearestProgress;
            nearestDemonSpeed = nearestSpeed;
            danger = inDanger && eliminatedAt == 0L;
            shots = includeArena ? new ArrayList<Shot>(state.shots) : Collections.<Shot>emptyList();
        }
    }
    public static final class Demon {
        public final long id;
        public final double progress, speed;
        public final boolean fast, tough, boss;
        public final int health, maxHealth, points, kind;
        Demon(Enemy enemy, long at) {
            id = enemy.id; progress = enemy.progress(at); fast = enemy.fast; tough = enemy.tough; health = enemy.health;
            maxHealth = enemy.points; points = enemy.points; boss = enemy.boss; kind = enemy.kind;
            speed = 1D / (enemy.arrivesAt - enemy.spawnedAt);
        }
    }
    public static final class Shot {
        public final long id, at;
        public final String username;
        public final double progress;
        public final boolean hit, lightning, holy;
        Shot(long id, String username, double progress, long at, boolean hit, boolean lightning, boolean holy) {
            this.id = id; this.username = username; this.progress = progress; this.at = at; this.hit = hit;
            this.lightning = lightning; this.holy = holy;
        }
    }

    public enum BagPrize { PERMANENT_GUN, TEMPORARY_GUN, LIGHTNING, EMPTY, ANGEL_SCEPTER }

    public static final class BagReward {
        public final String bagId;
        public final int choice, hits, points;
        public final BagPrize prize;
        public final boolean rescued;

        BagReward(String bagId, int choice, BagPrize prize, ShotResult strike) {
            this.bagId = bagId; this.choice = choice; this.prize = prize;
            this.hits = strike == null ? 0 : strike.hits;
            this.points = strike == null ? 0 : strike.points;
            this.rescued = strike != null && strike.rescued;
        }
    }

    public static final class BagState {
        public final String id;
        public final int count;
        public final long version;
        public final BagReward lastReward;

        BagState(PlayerProgress player) {
            this.id = player.bagId; this.count = player.bagCount; this.version = player.bagVersion;
            this.lastReward = player.lastBagReward;
        }
    }

    public static final class ShotResult {
        public final int bullets, hits, kills, points;
        public final boolean rescued;
        ShotResult(int bullets, int hits, int kills, int points, boolean rescued) {
            this.bullets = bullets; this.hits = hits; this.kills = kills; this.rescued = rescued;
            this.points = points;
        }
    }
}
