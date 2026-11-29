package com.globits.richy.service.impl;

import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import javax.annotation.PreDestroy;
import javax.persistence.EntityManager;
import javax.persistence.Query;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.annotation.Secured;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.joda.time.LocalDateTime;

import com.globits.richy.dto.BattleOnlineAnswerDto;
import com.globits.richy.dto.BattleOnlineAnswerOptionDto;
import com.globits.richy.dto.BattleOnlineAnswerResultDto;
import com.globits.richy.dto.BattleOnlineCreateRoomDto;
import com.globits.richy.dto.BattleOnlineEventDto;
import com.globits.richy.dto.BattleOnlineGuessAnswerDto;
import com.globits.richy.dto.BattleOnlineClassicAnswerDto;
import com.globits.richy.dto.BattleOnlinePasswordChoiceDto;
import com.globits.richy.dto.BattleOnlinePasswordGuessDto;
import com.globits.richy.dto.BattleOnlinePasswordGuessResultDto;
import com.globits.richy.dto.BattleOnlinePasswordOptionDto;
import com.globits.richy.dto.BattleOnlinePetSelectionDto;
import com.globits.richy.dto.BattleOnlinePlayerDto;
import com.globits.richy.dto.BattleOnlineQuestionDto;
import com.globits.richy.dto.BattleOnlineRoomDto;
import com.globits.richy.dto.BattleOnlineAdminRoomDto;
import com.globits.richy.dto.BattleOnlineRoomSettingsDto;
import com.globits.richy.dto.BattleOnlineRevealLetterDto;
import com.globits.richy.dto.BattleOnlineTeamAssignmentDto;
import com.globits.richy.dto.BattleOnlineUseSkillDto;
import com.globits.richy.battle.DemonDefenseGame;
import com.globits.richy.battle.BattleScoreRedistribution;
import com.globits.richy.battle.GiftDropGame;
import com.globits.richy.battle.GiftLightningGame;
import com.globits.richy.dto.BattleOnlineGiftClaimDto;
import com.globits.richy.dto.BattleOnlineGiftClaimResultDto;
import com.globits.richy.battle.BattleExercisePreload;
import com.globits.richy.battle.BattleVocabularyPreload;
import com.globits.richy.battle.BattleExerciseQuestions;
import com.globits.richy.dto.QuestionForGamesDto;
import com.globits.richy.domain.TestResult;
import com.globits.richy.domain.Topic;
import com.globits.richy.repository.TestResultRepository;
import com.globits.richy.repository.TopicRepository;
import com.globits.richy.service.BattleOnlineException;
import com.globits.richy.service.BattleOnlineService;
import com.globits.richy.service.BattleMusicConfigService;
import com.globits.security.domain.User;
import com.globits.security.domain.Role;
import com.globits.security.repository.UserRepository;

@Service
public class BattleOnlineServiceImpl implements BattleOnlineService {
    private static final Logger LOG = LoggerFactory.getLogger(BattleOnlineServiceImpl.class);

    @Autowired
    private PlatformTransactionManager transactionManager;

    private static final String LOBBY = "LOBBY";
    private static final String PLAYING = "PLAYING";
    private static final String FINISHED = "FINISHED";
    private static final String EXPIRED = "EXPIRED";

    private static final String MODE_CLASSIC = "CLASSIC";
    private static final String MODE_COUNTDOWN = "COUNTDOWN";
    private static final String MODE_MONEY_BEG = "MONEY_BEG";
    private static final String MODE_ESCAPE_DUMB_DEMON = "ESCAPE_DUMB_DEMON";
    private static final String MODE_DEMON_DEFENSE = "DEMON_DEFENSE";
    private static final String MODE_GUESS_WORD = "GUESS_WORD";
    private static final String MODE_LUM_NGAY = "LUM_NGAY";

    private static final String PET_MAM_HOC = "MAM_HOC";
    private static final String PET_CAPYBARA_EGG = "CAPYBARA_EGG";
    private static final String PET_CUTE_PERRY = "CUTE_PERRY";
    private static final String PET_CUTE_DOG = "CUTE_DOG";
    private static final String PET_CUTE_TOM_CAT = "CUTE_TOM_CAT";
    private static final String PET_CUTE_JERRY_MOUSE = "CUTE_JERRY_MOUSE";
    private static final String PET_CUTE_TUFFY_MOUSE = "CUTE_TUFFY_MOUSE";
    private static final String PET_CUTE_PIKACHU = "CUTE_PIKACHU";
    private static final String PET_SPARKLING_LIGHTNING = "SPARKLING_LIGHTNING";
    private static final String PET_GOKU_KID = "GOKU_KID";
    private static final String PET_GOKU_SSJ1 = "GOKU_SSJ1";
    private static final String PET_GOKU_SSJ2 = "GOKU_SSJ2";
    private static final String PET_GOKU_SSJ4 = "GOKU_SSJ4";
    private static final String PET_HALLOWEEN_PUMPKIN = "HALLOWEEN_PUMPKIN";
    private static final String PET_CHRISTMAS_TREE = "CHRISTMAS_TREE";
    private static final String PET_SANTA_REINDEER = "SANTA_REINDEER";
    private static final String PET_OLAF = "OLAF";
    private static final String PET_ARAGONDA = "ARAGONDA";
    private static final ZoneId PET_SEASON_ZONE = ZoneId.of("Asia/Bangkok");
    private Clock petSeasonClock = Clock.systemUTC();
    private static final int CAPYBARA_UNLOCK_LEVEL = 3;
    private static final int CUTE_PERRY_UNLOCK_LEVEL = 4;
    private static final int CUTE_DOG_UNLOCK_LEVEL = 6;
    private static final int CUTE_TOM_CAT_UNLOCK_LEVEL = 9;
    private static final int CUTE_JERRY_MOUSE_UNLOCK_LEVEL = 12;
    private static final int CUTE_TUFFY_MOUSE_UNLOCK_LEVEL = 15;
    private static final int CUTE_PIKACHU_UNLOCK_LEVEL = 18;
    private static final int SPARKLING_LIGHTNING_UNLOCK_LEVEL = 20;
    private static final int GOKU_KID_UNLOCK_LEVEL = 21;
    private static final int GOKU_SSJ1_UNLOCK_LEVEL = 23;
    private static final int GOKU_SSJ2_UNLOCK_LEVEL = 24;
    private static final int GOKU_SSJ4_UNLOCK_LEVEL = 25;
    private static final int ARAGONDA_UNLOCK_LEVEL = 26;

    private static final String GUESS_ADVANCE_AUTO = "AUTO";
    private static final String GUESS_ADVANCE_HOST_CONTROL = "HOST_CONTROL";
    private static final String GUESS_PHASE_QUESTION = "QUESTION";
    private static final String GUESS_PHASE_REVIEW = "REVIEW";
    private static final String GUESS_PHASE_WAITING_HOST = "WAITING_HOST";
    private static final long GUESS_REVIEW_DURATION_MS = 3000L;
    private static final long AUTO_SUBMIT_GRACE_MS = 1500L;
    private static final int VIDEO_RESUME_REWIND_SECONDS = 10;

    private static final String SKILL_FREEZE = "FREEZE";
    private static final String SKILL_REDISTRIBUTE_SCORE = BattleScoreRedistribution.SKILL_TYPE;
    private static final String SKILL_INVERT = "INVERT";
    private static final String SKILL_BREAK_STREAK = "BREAK_STREAK";
    private static final String SKILL_UNFREEZE = "UNFREEZE";
    private static final String SKILL_ROTTEN_EGG_THROW = "ROTTEN_EGG_THROW";
    private static final String SKILL_STEAL_SCORE = "STEAL_SCORE";
    private static final String SKILL_FIRE_UP = "FIRE_UP";
    private static final String SKILL_MONEY_BEG = "MONEY_BEG";
    private static final String SKILL_RESET_PASSWORD = "RESET_PASSWORD";
    private static final List<String> SKILL_TYPES = java.util.Arrays.asList(
            SKILL_FREEZE, SKILL_INVERT, SKILL_BREAK_STREAK, SKILL_UNFREEZE,
            SKILL_STEAL_SCORE, SKILL_FIRE_UP, SKILL_MONEY_BEG, SKILL_RESET_PASSWORD, SKILL_REDISTRIBUTE_SCORE);

    private static final long FREEZE_DURATION_MS = 3000L;
    private static final long INVERT_DURATION_MS = 7000L;
    private static final long FIRE_UP_DURATION_MS = 15000L;
    private static final long LOBBY_EXPIRATION_MS =
            TimeUnit.MINUTES.toMillis(5L);
    private static final long FINISHED_EXPIRATION_MS =
            TimeUnit.MINUTES.toMillis(5L);
    private static final double FIRE_UP_SCORE_MULTIPLIER = 1.2D;
    private static final double MONEY_BEG_STEAL_RATE = 0.40D;
    private static final long PASSWORD_GUESS_DURATION_MS = 10000L;
    private static final double MONEY_BEG_SKILL_RATE = 0.17D;
    private static final double COUNTDOWN_SKILL_RATE_FACTOR = 0.75D;
    private static final double ESCAPE_INVERT_SKILL_RATE = 0.08D;
    private static final int SKILL_TARGET_CANDIDATE_COUNT = 4;
    private static final int SKILL_TARGET_RANDOM_SLOT_COUNT = 2;
    private static final double SKILL_TOP_RANK_WEIGHT = 1.4D;
    private static final int MAX_RECENT_EVENTS = 12;

    private static final String[] PASSWORD_OPTION_KEYS =
            new String[] {"A", "B", "C"};

    private static final String[] PASSWORD_GUESS_OPTION_KEYS =
            new String[] {"A", "B", "C"};

    /* Mật khẩu chỉ gồm chữ thường ASCII và dấu cách, không có ký hiệu/số. */
    private static final String[] PASSWORD_PHRASES = new String[] {
        "may con ga", "cham hoc di", "dung cuop toi", "chan de",
        "tam bat bien", "tich duc", "cho con", "meo con", "lon con",
        "ga con", "me handsome", "i love football", "di ngu di",
        "dung hack nua", "xin nhe thoi", "con cai nit", "vi toi rong",
        "tha cho toi", "hoc bai chua", "an com chua", "binh tinh nao",
        "khong co tien", "cho xin lai", "dung tham lam", "lam nguoi tot",
        "toi vo toi", "cuop it thoi", "diem cua toi", "keep calm now",
        "no money now", "good luck now", "try again now", "de toi yen",
        "dung nhin nua", "hoc di ban", "xin dung cuop", "vi dang buon",
        "nhe tay thoi"
    };

    private static final String[] PASSWORD_ICONS = new String[] {
        "🔥", "💰", "🐸", "🌙", "⭐", "🍀", "🎲", "🚀", "👑", "💎"
    };

    private static final String PASSWORD_PUNCTUATION = "!@#$%^&*?+-_";
    private static final String PASSWORD_INFIX_PUNCTUATION = "^*?!@#$%&";
    private static final String PASSWORD_WORD_SEPARATORS = "-_.";

    /*
     * COUNTDOWN ôn lại câu sai theo spaced repetition ngắn:
     * sau 5-7 câu khác mới đưa câu sai quay lại.
     */
    private static final int COUNTDOWN_REVIEW_MIN_GAP = 5;
    private static final int COUNTDOWN_REVIEW_MAX_GAP = 7;

    private static final int MAX_PLAYERS = 20;

    /* Tài khoản bộ từ dùng chung "EM YÊU INH LÍCH" giống DAILY VOCAB. */
    private static final Long SHARED_VOCAB_USER_ID = 26L;

    /*
     * Lazy preload server-side.
     * 1000 từ = khoảng 20 batch x 50.
     */
    private static final int PRELOAD_BATCH_SIZE = 50;
    private static final long PRELOAD_BATCH_DELAY_MS = 150L;
    private static final int PRELOAD_MAX_RETRY = 3;

    private static final int MIN_CLASSIC_QUESTIONS = 1;
    private static final int MAX_CLASSIC_QUESTIONS = 5000;

    private static final int MIN_SECONDS_PER_QUESTION = 3;
    private static final int MAX_SECONDS_PER_QUESTION = 120;

    private static final int MIN_COUNTDOWN_MINUTES = 1;
    private static final int MAX_COUNTDOWN_MINUTES = 180;

    private static final int DEFAULT_WRONG_ANSWER_FREEZE_SECONDS = 3;
    private static final int MIN_WRONG_ANSWER_FREEZE_SECONDS = 1;
    private static final int MAX_WRONG_ANSWER_FREEZE_SECONDS = 60;

    private static final int MAX_TEAM_COUNT = 10;

    private static final char[] ROOM_CHARS =
            "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();

    private final Map<String, RoomState> rooms =
            new ConcurrentHashMap<String, RoomState>();

    private final Map<String, ScheduledFuture<?>> classicTimers =
            new ConcurrentHashMap<String, ScheduledFuture<?>>();

    private final Map<String, ScheduledFuture<?>> guessRevealTimers =
            new ConcurrentHashMap<String, ScheduledFuture<?>>();

    private final Map<String, ScheduledFuture<?>> matchTimers =
            new ConcurrentHashMap<String, ScheduledFuture<?>>();
    private final Map<String, ScheduledFuture<?>> demonTimers =
            new ConcurrentHashMap<String, ScheduledFuture<?>>();

    private final Map<String, ScheduledFuture<?>> preloadTimers =
            new ConcurrentHashMap<String, ScheduledFuture<?>>();

    private final Map<String, ScheduledFuture<?>> lobbyExpirationTimers =
            new ConcurrentHashMap<String, ScheduledFuture<?>>();

    private final Map<String, ScheduledFuture<?>> finishedExpirationTimers =
            new ConcurrentHashMap<String, ScheduledFuture<?>>();

    private final ScheduledExecutorService scheduler =
            Executors.newScheduledThreadPool(4);

    private final Random random = new SecureRandom();

    @Autowired
    private BattleVocabularyPreload vocabularyPreload;

    @Autowired
    private BattleExercisePreload exercisePreload;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    @Autowired
    private TestResultRepository testResultRepository;

    @Autowired
    private TopicRepository topicRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private BattleMusicConfigService battleMusicConfigService;

    @Override
    @Secured("ROLE_ADMIN")
    public List<BattleOnlineAdminRoomDto> getAdminRooms() {
        requireAdministrator();
        List<BattleOnlineAdminRoomDto> result = new ArrayList<BattleOnlineAdminRoomDto>();
        for (RoomState room : new ArrayList<RoomState>(rooms.values())) {
            synchronized (room) {
                if (rooms.get(room.code) == room && !room.adminTerminated &&
                        (LOBBY.equals(room.status) || PLAYING.equals(room.status))) {
                    result.add(adminRoomSummaryLocked(room));
                }
            }
        }
        Collections.sort(result, new Comparator<BattleOnlineAdminRoomDto>() {
            @Override public int compare(BattleOnlineAdminRoomDto first, BattleOnlineAdminRoomDto second) {
                int activity = Long.compare(second.getUpdatedAt(), first.getUpdatedAt());
                return activity != 0 ? activity : first.getCode().compareTo(second.getCode());
            }
        });
        return result;
    }

    @Override
    @Secured("ROLE_ADMIN")
    public BattleOnlineAdminRoomDto terminateRoomAsAdmin(String roomCode) {
        requireAdministrator();
        RoomState room = requireRoom(roomCode);
        BattleOnlineAdminRoomDto result;
        synchronized (room) {
            if (rooms.get(room.code) != room || EXPIRED.equals(room.status)) {
                throw new BattleOnlineException(HttpStatus.NOT_FOUND, "Phòng không còn tồn tại.");
            }
            if (!room.adminTerminated) {
                room.adminTerminated = true;
                room.preloadGeneration++;
                room.vocabularyQuestionIds = null;
                room.loadingQuestions = false;
                cancelPreloadTimer(room.code);
                cancelLobbyExpirationTimer(room.code);
                cancelClassicTimer(room.code);
                cancelGuessRevealTimer(room.code);
                cancelMatchTimer(room.code);
                cancelPasswordGuessTimersLocked(room);
                if (PLAYING.equals(room.status)) {
                    // Administrative closure skips the optional post-game egg phase.
                    completeMatchLocked(room);
                } else if (LOBBY.equals(room.status)) {
                    room.status = FINISHED;
                    room.battleResultsSaved = true; // No match was played in this lobby.
                    room.questionEndsAt = 0L;
                    room.matchEndsAt = 0L;
                    room.giftOpening = false;
                    room.giftOpeningEndsAt = 0L;
                    scheduleFinishedExpiration(room);
                }
            } else if (room.startedAt > 0L && !room.battleResultsSaved) {
                // A failed EXP transaction may be retried without awarding successful users twice.
                saveBattleResultsLocked(room);
            }
            room.updatedAt = System.currentTimeMillis();
            result = adminRoomSummaryLocked(room);
        }
        broadcastGeneric(room);
        return result;
    }

    private void requireAdministrator() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated() && authentication.getAuthorities() != null) {
            for (GrantedAuthority role : authentication.getAuthorities()) {
                if (role != null && "ROLE_ADMIN".equals(role.getAuthority())) { return; }
            }
        }
        throw new BattleOnlineException(HttpStatus.FORBIDDEN, "Chỉ ADMIN có thể quản lý toàn bộ phòng Battle Online.");
    }

    private BattleOnlineAdminRoomDto adminRoomSummaryLocked(RoomState room) {
        BattleOnlineAdminRoomDto summary = new BattleOnlineAdminRoomDto();
        summary.setCode(room.code); summary.setStatus(room.status); summary.setMode(room.settings.mode);
        summary.setHostUsername(room.hostUsername);
        PlayerState host = room.players.get(room.hostUsername);
        summary.setHostDisplayName(host == null ? room.hostUsername : displayName(host));
        summary.setTopicName(room.settings.topicNames.isEmpty() ? "Battle Online" : joinText(room.settings.topicNames, " • "));
        summary.setCreatedAt(room.createdAt); summary.setStartedAt(room.startedAt); summary.setUpdatedAt(room.updatedAt);
        summary.setMatchEndsAt(room.matchEndsAt); summary.setGiftOpening(room.giftOpening); summary.setAdminTerminated(room.adminTerminated);
        int players = 0, connected = 0, spectators = 0;
        for (PlayerState player : room.players.values()) {
            if (player.spectator) { spectators++; }
            else { players++; if (player.connected) { connected++; } }
        }
        summary.setPlayerCount(players); summary.setConnectedPlayerCount(connected); summary.setSpectatorCount(spectators);
        return summary;
    }


    @Override
    public BattleOnlinePetSelectionDto selectPet(
            String username,
            BattleOnlinePetSelectionDto selectionDto) {

        if (isBlank(username)) {
            throw new BattleOnlineException(
                    HttpStatus.UNAUTHORIZED,
                    "Bạn chưa đăng nhập."
            );
        }

        User user = userRepository.findByUsernameAndPerson(username);
        if (user == null) {
            throw new BattleOnlineException(
                    HttpStatus.NOT_FOUND,
                    "Không tìm thấy người dùng."
            );
        }

        int level = Math.max(0, user.getVocabularyExperienceLevel());
        boolean allPetsUnlocked = hasAdminRole(user);
        String selectedPet = normalizePetKey(
                selectionDto != null ? selectionDto.getPetKey() : null
        );
        if (!allPetsUnlocked && PET_ARAGONDA.equals(selectedPet) && level < ARAGONDA_UNLOCK_LEVEL) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Aragonda được mở khóa ở level 26, sau SSJ4.");
        }

        if (!allPetsUnlocked && PET_HALLOWEEN_PUMPKIN.equals(selectedPet) && !isHalloweenPetSeason()) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST,
                    "Bí ngô Halloween chỉ được chọn từ ngày 1/10 đến hết ngày 5/11 hằng năm (UTC+7).");
        }
        if (!allPetsUnlocked && isChristmasPet(selectedPet) && !isChristmasPetSeason()) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST,
                    "Pet Giáng sinh chỉ được chọn từ ngày 5/11 đến hết ngày 31/12 hằng năm (UTC+7).");
        }

        if (!allPetsUnlocked && PET_CAPYBARA_EGG.equals(selectedPet) && level < CAPYBARA_UNLOCK_LEVEL) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Trứng capybara được mở khóa khi đạt level 3."
            );
        }
        if (!allPetsUnlocked && PET_CUTE_PERRY.equals(selectedPet) && level < CUTE_PERRY_UNLOCK_LEVEL) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Perry được mở khóa khi đạt level 4."
            );
        }
        if (!allPetsUnlocked && PET_CUTE_DOG.equals(selectedPet) && level < CUTE_DOG_UNLOCK_LEVEL) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Trứng Cute Dog được mở khóa khi đạt level 6."
            );
        }
        if (
            !allPetsUnlocked && PET_CUTE_TOM_CAT.equals(selectedPet) &&
            level < CUTE_TOM_CAT_UNLOCK_LEVEL
        ) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Trứng Mèo Tom được mở khóa khi đạt level 9."
            );
        }
        if (
            !allPetsUnlocked && PET_CUTE_JERRY_MOUSE.equals(selectedPet) &&
            level < CUTE_JERRY_MOUSE_UNLOCK_LEVEL
        ) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Trứng Chuột Jerry được mở khóa khi đạt level 12."
            );
        }

        if (
            !allPetsUnlocked && PET_CUTE_TUFFY_MOUSE.equals(selectedPet) &&
            level < CUTE_TUFFY_MOUSE_UNLOCK_LEVEL
        ) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Trứng Chuột Tuffy được mở khóa khi đạt level 15."
            );
        }

        if (
            !allPetsUnlocked && PET_CUTE_PIKACHU.equals(selectedPet) &&
            level < CUTE_PIKACHU_UNLOCK_LEVEL
        ) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Trứng Pikachu được mở khóa khi đạt level 18."
            );
        }

        if (!allPetsUnlocked && PET_SPARKLING_LIGHTNING.equals(selectedPet) && level < SPARKLING_LIGHTNING_UNLOCK_LEVEL) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST,
                    "Tia sét lấp lánh được mở khóa khi đạt level 20.");
        }
        int gokuUnlockLevel = gokuPetUnlockLevel(selectedPet);
        if (!allPetsUnlocked && level < gokuUnlockLevel) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST,
                    (PET_GOKU_KID.equals(selectedPet) ? "Trứng Goku nhí" : "Dạng Goku này") +
                    " được mở khóa khi đạt level " + gokuUnlockLevel + ".");
        }

        int dragonBallUnlockLevel = dragonBallUnlockLevel(selectedPet);
        if (!allPetsUnlocked && level < dragonBallUnlockLevel) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST,
                    "Ngọc rồng được mở khóa khi đạt level " + dragonBallUnlockLevel + ".");
        }
        user.setSelectedLearningPet(selectedPet);
        userRepository.save(user);

        List<RoomState> changedRooms = new ArrayList<RoomState>();
        for (RoomState room : rooms.values()) {
            boolean changed = false;
            synchronized (room) {
                PlayerState player = room.players.get(username);
                if (player != null) {
                    player.vocabularyExperienceLevel = level;
                    player.allPetsUnlocked = allPetsUnlocked;
                    player.selectedPetKey = selectedPet;
                    changed = true;
                }
            }
            if (changed) {
                changedRooms.add(room);
            }
        }

        for (RoomState room : changedRooms) {
            broadcastGeneric(room);
        }

        return buildPetSelectionDto(selectedPet, level, allPetsUnlocked);
    }


    private BattleOnlinePetSelectionDto buildPetSelectionDto(
            String selectedPet,
            int level,
            boolean allPetsUnlocked) {

        BattleOnlinePetSelectionDto result = new BattleOnlinePetSelectionDto();
        result.setSelectedPetKey(effectiveSeasonalPetKey(selectedPet, allPetsUnlocked));
        result.setVocabularyExperienceLevel(Math.max(0, level));
        result.setAllPetsUnlocked(allPetsUnlocked);
        List<String> unlocked = new ArrayList<String>();
        unlocked.add(PET_MAM_HOC);
        if (allPetsUnlocked || level >= ARAGONDA_UNLOCK_LEVEL) { unlocked.add(PET_ARAGONDA); }
        if (allPetsUnlocked || isHalloweenPetSeason()) {
            unlocked.add(PET_HALLOWEEN_PUMPKIN);
        }
        if (allPetsUnlocked || isChristmasPetSeason()) {
            unlocked.add(PET_CHRISTMAS_TREE);
            unlocked.add(PET_SANTA_REINDEER);
            unlocked.add(PET_OLAF);
        }
        if (allPetsUnlocked || level >= CAPYBARA_UNLOCK_LEVEL) {
            unlocked.add(PET_CAPYBARA_EGG);
        }
        if (allPetsUnlocked || level >= CUTE_PERRY_UNLOCK_LEVEL) {
            unlocked.add(PET_CUTE_PERRY);
        }
        if (allPetsUnlocked || level >= CUTE_DOG_UNLOCK_LEVEL) {
            unlocked.add(PET_CUTE_DOG);
        }
        if (allPetsUnlocked || level >= CUTE_TOM_CAT_UNLOCK_LEVEL) {
            unlocked.add(PET_CUTE_TOM_CAT);
        }
        if (allPetsUnlocked || level >= CUTE_JERRY_MOUSE_UNLOCK_LEVEL) {
            unlocked.add(PET_CUTE_JERRY_MOUSE);
        }
        if (allPetsUnlocked || level >= CUTE_TUFFY_MOUSE_UNLOCK_LEVEL) {
            unlocked.add(PET_CUTE_TUFFY_MOUSE);
        }
        if (allPetsUnlocked || level >= CUTE_PIKACHU_UNLOCK_LEVEL) {
            unlocked.add(PET_CUTE_PIKACHU);
        }
        if (allPetsUnlocked || level >= SPARKLING_LIGHTNING_UNLOCK_LEVEL) {
            unlocked.add(PET_SPARKLING_LIGHTNING);
        }
        if (allPetsUnlocked || level >= GOKU_KID_UNLOCK_LEVEL) {
            unlocked.add(PET_GOKU_KID);
        }
        if (allPetsUnlocked || level >= GOKU_SSJ1_UNLOCK_LEVEL) {
            unlocked.add(PET_GOKU_SSJ1);
        }
        if (allPetsUnlocked || level >= GOKU_SSJ2_UNLOCK_LEVEL) {
            unlocked.add(PET_GOKU_SSJ2);
        }
        if (allPetsUnlocked || level >= GOKU_SSJ4_UNLOCK_LEVEL) {
            unlocked.add(PET_GOKU_SSJ4);
        }
        for (int stars = 1; stars <= 7; stars++) {
            if (allPetsUnlocked || level >= 5 + stars) { unlocked.add("DRAGON_BALL_" + stars); }
        }
        result.setUnlockedPetKeys(unlocked);
        return result;
    }


    private boolean hasAdminRole(User user) {
        if (user == null || user.getRoles() == null) { return false; }
        for (Role role : user.getRoles()) {
            if (role != null && "ROLE_ADMIN".equals(role.getName())) { return true; }
        }
        return false;
    }


    private int dragonBallUnlockLevel(String petKey) {
        return petKey != null && petKey.matches("DRAGON_BALL_[1-7]")
                ? 5 + Character.digit(petKey.charAt(petKey.length() - 1), 10) : 0;
    }

    private int gokuPetUnlockLevel(String petKey) {
        if (PET_GOKU_KID.equals(petKey)) { return GOKU_KID_UNLOCK_LEVEL; }
        if (PET_GOKU_SSJ1.equals(petKey)) { return GOKU_SSJ1_UNLOCK_LEVEL; }
        if (PET_GOKU_SSJ2.equals(petKey)) { return GOKU_SSJ2_UNLOCK_LEVEL; }
        if (PET_GOKU_SSJ4.equals(petKey)) { return GOKU_SSJ4_UNLOCK_LEVEL; }
        return 0;
    }

    private String normalizePetKey(String petKey) {
        String normalized = clean(petKey).toUpperCase(Locale.ROOT);
        if (PET_ARAGONDA.equals(normalized)) { return PET_ARAGONDA; }
        if (dragonBallUnlockLevel(normalized) > 0) { return normalized; }
        if (PET_CAPYBARA_EGG.equals(normalized)) {
            return PET_CAPYBARA_EGG;
        }
        if (PET_CUTE_PERRY.equals(normalized)) {
            return PET_CUTE_PERRY;
        }
        if (PET_CUTE_DOG.equals(normalized)) {
            return PET_CUTE_DOG;
        }
        if (PET_CUTE_TOM_CAT.equals(normalized)) {
            return PET_CUTE_TOM_CAT;
        }
        if (PET_CUTE_JERRY_MOUSE.equals(normalized)) {
            return PET_CUTE_JERRY_MOUSE;
        }
        if (PET_CUTE_TUFFY_MOUSE.equals(normalized)) {
            return PET_CUTE_TUFFY_MOUSE;
        }
        if (PET_SPARKLING_LIGHTNING.equals(normalized)) {
            return PET_SPARKLING_LIGHTNING;
        }
        if (gokuPetUnlockLevel(normalized) > 0) { return normalized; }
        if (PET_HALLOWEEN_PUMPKIN.equals(normalized)) {
            return PET_HALLOWEEN_PUMPKIN;
        }
        if (isChristmasPet(normalized)) { return normalized; }
        return PET_CUTE_PIKACHU.equals(normalized)
                ? PET_CUTE_PIKACHU : PET_MAM_HOC;
    }

    private boolean isHalloweenPetSeason() {
        LocalDate today = LocalDate.now(petSeasonClock.withZone(PET_SEASON_ZONE));
        return today.getMonthValue() == 10 || (today.getMonthValue() == 11 && today.getDayOfMonth() <= 5);
    }

    private String effectiveSeasonalPetKey(String petKey, boolean allPetsUnlocked) {
        String normalized = normalizePetKey(petKey);
        if (allPetsUnlocked) { return normalized; }
        if (PET_HALLOWEEN_PUMPKIN.equals(normalized) && !isHalloweenPetSeason()) { return PET_MAM_HOC; }
        if (isChristmasPet(normalized) && !isChristmasPetSeason()) { return PET_MAM_HOC; }
        return normalized;
    }

    private boolean isChristmasPet(String petKey) {
        return PET_CHRISTMAS_TREE.equals(petKey) || PET_SANTA_REINDEER.equals(petKey) || PET_OLAF.equals(petKey);
    }

    private boolean isChristmasPetSeason() {
        LocalDate today = LocalDate.now(petSeasonClock.withZone(PET_SEASON_ZONE));
        return today.getMonthValue() == 12 || (today.getMonthValue() == 11 && today.getDayOfMonth() >= 5);
    }


    /* =========================================================
       ROOM
       ========================================================= */

    @Override
    public BattleOnlineRoomDto createRoom(
            String username,
            BattleOnlineCreateRoomDto createDto) {

        username = requireUsername(username);

        if (
            createDto == null ||
            (cleanTopicIds(createDto.getTopicIds()).isEmpty() && cleanTopicIds(createDto.getExerciseTestIds()).isEmpty())
        ) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Hãy chọn bài từ vựng hoặc đề tổng hợp trước khi tạo phòng."
            );
        }

        List<Long> topicIds =
                cleanTopicIds(createDto.getTopicIds());

        List<Long> exerciseTestIds = cleanTopicIds(createDto.getExerciseTestIds());
        boolean comprehensive = !exerciseTestIds.isEmpty();
        if (topicIds.isEmpty() && !comprehensive) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Bài từ vựng không hợp lệ."
            );
        }

        PlayerIdentity identity =
                findPlayerIdentity(username);

        Long questionOwnerUserId =
                resolveQuestionOwnerUserId(
                        identity.userId,
                        comprehensive ? identity.userId : createDto.getQuestionOwnerUserId()
                );

        BattleExercisePreload.Plan exercisePlan = comprehensive
                ? exercisePreload.plan(exerciseTestIds, identity.userId) : null;

        detachFromOldRooms(username);

        RoomState room = new RoomState();

        room.code = newRoomCode();
        room.status = LOBBY;
        room.hostUsername = username;
        room.hostUserId = identity.userId;
        room.ownerUserId = questionOwnerUserId;

        room.settings.topicIds = topicIds;
        room.settings.topicNames =
                cleanTopicNames(createDto.getTopicNames());

        room.settings.mode = MODE_CLASSIC;
        room.settings.questionCount = 20;
        room.settings.secondsPerQuestion = 10;
        room.settings.guessLevels = allGuessLevels();
        room.settings.guessAdvanceMode = GUESS_ADVANCE_AUTO;
        room.settings.countdownMinutes = 5;
        room.settings.wrongAnswerFreezeSeconds =
                DEFAULT_WRONG_ANSWER_FREEZE_SECONDS;
        room.settings.teamCount = 0;
        room.settings.doubleActionUsername = null;
        if (comprehensive) { setExerciseSourceLocked(room, exerciseTestIds, exercisePlan); }

        PlayerState host = new PlayerState();
        host.userId = identity.userId;
        host.username = username;
        host.realName = identity.displayName;
        host.displayName = identity.displayName;
        host.vocabularyExperienceLevel = identity.vocabularyExperienceLevel;
        host.allPetsUnlocked = identity.allPetsUnlocked;
        host.selectedPetKey = identity.selectedPetKey;
        host.host = true;
        host.spectator = true;
        host.ready = true;
        host.connected = true;

        room.players.put(username, host);
        rooms.put(room.code, room);
        scheduleLobbyExpiration(room.code);

        BattleOnlineRoomDto dto = snapshot(room, username);
        broadcastGeneric(room);
        schedulePreload(room.code, 0L);
        return dto;
    }


    private void setExerciseSourceLocked(RoomState room, List<Long> ids, BattleExercisePreload.Plan plan) {
        room.settings.questionSource = "COMPREHENSIVE";
        room.settings.exerciseTestIds = ids;
        room.settings.topicIds.clear();
        room.settings.topicNames = plan.titles();
        room.exerciseQuestionPlan = plan;
        room.totalLessonWords = plan.size();
    }

    private void appendExerciseTurnsLocked(RoomState room, List<BattleExerciseQuestions.Turn> turns) {
        for (BattleExerciseQuestions.Turn turn : turns) {
            QuestionState question = new QuestionState();
            question.id = turn.id;
            question.question = turn.prompt;
            question.meaning = turn.prompt;
            question.correctText = turn.correctSummary();
            question.exercise = turn;
            room.preparedQuestions.put(turn.id, question);
        }
    }

    private String exerciseSubmissionSummary(QuestionState question, BattleOnlineAnswerDto dto) {
        if (question.exercise.isFindMistakes()) { return question.exercise.findMistakesSubmissionSummary(dto.getExerciseAnswers()); }
        if (dto.getExerciseAnswers() == null) { return ""; }
        List<String> answers = new ArrayList<String>();
        for (com.globits.richy.dto.BattleOnlineExerciseDto.Item item : question.exercise.content.items) {
            List<String> values = dto.getExerciseAnswers().get(item.id);
            List<String> texts = new ArrayList<String>();
            if (values != null) {
                for (String value : values) {
                    String text = value;
                    for (BattleOnlineAnswerOptionDto option : item.options) {
                        if (option.getKey().equals(value)) { text = option.getText(); break; }
                    }
                    texts.add(text == null ? "" : text);
                }
            }
            answers.add((item.number == null ? "" : item.number + ": ") +
                    (texts.isEmpty() ? "Chưa trả lời" : String.join(", ", texts)));
        }
        return String.join("; ", answers);
    }

    private int gradeFindMistakes(QuestionState question, BattleOnlineAnswerDto dto) {
        return question.exercise != null && question.exercise.isFindMistakes()
                ? question.exercise.correctFindMistakes(dto.getExerciseAnswers()) : -1;
    }

    private double addFindMistakesPoints(PlayerState player, int correctCount, boolean standardPointAwarded, double scoreDelta) {
        if (correctCount <= 0) { return scoreDelta; }
        int extra = correctCount - (standardPointAwarded ? 1 : 0);
        player.score = roundScoreToOneDecimal(player.score + extra);
        return roundScoreToOneDecimal(scoreDelta + extra);
    }

    private void describeFindMistakesGrade(BattleOnlineAnswerResultDto result, QuestionState question, int correctCount, double scoreDelta) {
        if (correctCount < 0) { return; }
        int total = question.exercise.content.items.size();
        result.setFindMistakesCorrect(correctCount);
        result.setFindMistakesTotal(total);
        String summary = "Sửa đúng " + correctCount + "/" + total + " lỗi.";
        if (correctCount > 0 && correctCount < total) {
            result.setMessage(summary + " +" + formatScore(scoreDelta) + " điểm.");
        } else {
            String message = result.getMessage();
            result.setMessage(isBlank(message) ? summary : message + " " + summary);
        }
    }

    /** Vocabulary rooms use the host's words or the shared vocabulary account. */
    private Long resolveQuestionOwnerUserId(
            Long hostUserId,
            Long requestedOwnerUserId) {

        Long ownerUserId = requestedOwnerUserId != null
                ? requestedOwnerUserId
                : hostUserId;

        if (ownerUserId == null) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Không xác định được chủ sở hữu bộ từ."
            );
        }

        if (
            !ownerUserId.equals(hostUserId) &&
            !SHARED_VOCAB_USER_ID.equals(ownerUserId)
        ) {
            throw new BattleOnlineException(
                    HttpStatus.FORBIDDEN,
                    "Bạn chỉ có thể chọn từ của mình hoặc bộ từ EM YÊU INH LÍCH."
            );
        }

        return ownerUserId;
    }


    @Override
    public BattleOnlineRoomDto joinRoom(
            String roomCode,
            String username) {

        username = requireUsername(username);

        PlayerIdentity identity =
                findPlayerIdentity(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            if (room.kickedUsernames.contains(username)) {
                throw new BattleOnlineException(
                        HttpStatus.FORBIDDEN,
                        "HOST đã kích bạn khỏi phòng này."
                );
            }

            PlayerState existing =
                    room.players.get(username);

            if (room.adminTerminated && existing == null) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Phòng đã được ADMIN kết thúc.");
            }

            if (existing != null) {
                String previousRealName = existing.realName;
                existing.userId = identity.userId;
                existing.connected = true;
                existing.realName = identity.displayName;
                existing.vocabularyExperienceLevel = identity.vocabularyExperienceLevel;
                existing.allPetsUnlocked = identity.allPetsUnlocked;
                existing.selectedPetKey = identity.selectedPetKey;

                if (
                    isBlank(existing.displayName) ||
                    existing.displayName.equals(previousRealName)
                ) {
                    existing.displayName = identity.displayName;
                }

                if (
                    !existing.spectator &&
                    room.settings.teamCount >= 2 &&
                    (
                        existing.teamNumber < 1 ||
                        existing.teamNumber > room.settings.teamCount
                    )
                ) {
                    existing.teamNumber = nextBalancedTeamLocked(room);
                }

                if (!existing.spectator) {
                    existing.ready = true;
                }

                /*
                 * COUNTDOWN reconnect:
                 * nếu chưa có câu cá nhân thì cấp lại.
                 */
                if (
                    PLAYING.equals(room.status) &&
                    isCountdownLikeMode(room.settings.mode) &&
                    !existing.spectator &&
                    existing.currentQuestion == null
                ) {
                    if (
                        MODE_MONEY_BEG.equals(room.settings.mode) &&
                        isBlank(existing.currentPassword) &&
                        existing.passwordOptions.isEmpty()
                    ) {
                        preparePasswordSelectionLocked(existing);
                    }

                    assignNextCountdownQuestionLocked(
                            room,
                            existing
                    );
                }

                if (LOBBY.equals(room.status)) {
                    normalizeDoubleActionPlayerLocked(room);
                }

                dto = snapshotLocked(room, username);
            } else {
                if (PLAYING.equals(room.status) && MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
                    advanceDemonDefenseLocked(room, System.currentTimeMillis());
                    if (!PLAYING.equals(room.status)) {
                        throw new BattleOnlineException(HttpStatus.CONFLICT, "Trận đã kết thúc. Hãy chờ trận tiếp theo để tham gia.");
                    }
                }
                if (room.players.size() >= MAX_PLAYERS) {
                    throw new BattleOnlineException(
                            HttpStatus.CONFLICT,
                            "Phòng đã đủ " + MAX_PLAYERS + " người."
                    );
                }

                detachFromOldRooms(username);

                PlayerState player = new PlayerState();
                player.userId = identity.userId;
                player.username = username;
                player.realName = identity.displayName;
                player.displayName = identity.displayName;
                player.vocabularyExperienceLevel = identity.vocabularyExperienceLevel;
                player.allPetsUnlocked = identity.allPetsUnlocked;
                player.selectedPetKey = identity.selectedPetKey;
                player.connected = true;
                player.ready = true;

                room.players.put(username, player);

                if (room.settings.teamCount >= 2) {
                    player.teamNumber = PLAYING.equals(room.status) && MODE_DEMON_DEFENSE.equals(room.settings.mode)
                            ? nextLivingDemonTeamLocked(room) : nextBalancedTeamLocked(room);
                }
                syncDemonPlayersLocked(room, System.currentTimeMillis());

                /*
                 * Late join:
                 * - Không reset room, đồng hồ hay điểm của người đang chơi.
                 * - Người mới bắt đầu với score/streak/progress bằng 0.
                 * - COUNTDOWN nhận ngay một câu cá nhân trong phần thời gian
                 *   còn lại; CLASSIC tham gia ngay câu chung đang hiển thị.
                 */
                if (
                    PLAYING.equals(room.status) &&
                    isCountdownLikeMode(room.settings.mode)
                ) {
                    buildScoreMultiplierPlanLocked(room, player);
                    if (MODE_MONEY_BEG.equals(room.settings.mode)) {
                        preparePasswordSelectionLocked(player);
                    }

                    assignNextCountdownQuestionLocked(
                            room,
                            player
                    );
                }

                if (LOBBY.equals(room.status)) {
                    normalizeDoubleActionPlayerLocked(room);
                }

                dto = snapshotLocked(room, username);
            }
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto leaveRoom(
            String roomCode,
            String username) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);

        BattleOnlineRoomDto dto = null;
        boolean removeRoom = false;

        synchronized (room) {
            PlayerState player =
                    room.players.get(username);

            if (player == null) {
                return snapshotLocked(room, username);
            }

            if (PLAYING.equals(room.status)) {
                /*
                 * Giữ score/progress để reconnect.
                 */
                player.connected = false;
                completeQuestionIfAllAnsweredLocked(room);
            } else {
                room.players.remove(username);

                if (username.equals(room.hostUsername)) {
                    promoteHostLocked(room);
                }
            }

            if (room.players.isEmpty()) {
                removeRoom = true;
            } else {
                if (LOBBY.equals(room.status)) {
                    normalizeDoubleActionPlayerLocked(room);
                }

                dto = snapshotLocked(room, username);
            }
        }

        if (removeRoom) {
            destroyRoom(room.code);
            return null;
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto getRoom(
            String roomCode,
            String username) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);

        synchronized (room) {
            PlayerState player =
                    requirePlayer(room, username);

            /*
             * Tự phục hồi câu riêng của COUNTDOWN khi một lần cấp
             * câu trước đó không tìm được ứng viên. Frontend đang
             * polling getRoom nên người chơi sẽ không bị đứng mãi
             * ở màn hình "Đang lấy câu của bạn...".
             */
            if (
                PLAYING.equals(room.status) &&
                isCountdownLikeMode(room.settings.mode) &&
                !player.spectator &&
                player.currentQuestion == null &&
                player.pendingSkillType == null
            ) {
                assignNextCountdownQuestionLocked(
                        room,
                        player
                );
            }

            /*
             * Không còn nút bỏ qua skill trên giao diện. Nếu tất cả
             * đối thủ đã rời phòng thì tự nhả skill để người chơi không
             * bị kẹt ở modal không có mục tiêu.
             */
            releasePendingSkillWhenNoTargetLocked(
                    room,
                    player
            );

            return snapshotLocked(
                    room,
                    username
            );
        }
    }


    /* =========================================================
       LOBBY
       ========================================================= */

    @Override
    public BattleOnlineRoomDto setReady(
            String roomCode,
            String username,
            boolean ready) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requireLobby(room);

            PlayerState player =
                    requirePlayer(room, username);

            if (player.spectator) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Khán giả không cần READY. Hãy tắt chế độ khán giả trước."
                );
            }

            // Older clients still send this request. Joining the room now sets READY automatically.
            player.ready = true;

            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto updateDisplayName(
            String roomCode,
            String username,
            String displayName) {

        username = requireUsername(username);
        String normalizedDisplayName = clean(displayName)
                .replaceAll("[\\p{Cntrl}]", "");

        if (isBlank(normalizedDisplayName)) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Tên hiển thị không được để trống."
            );
        }

        if (normalizedDisplayName.codePointCount(0, normalizedDisplayName.length()) > 30) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Tên hiển thị tối đa 30 ký tự."
            );
        }

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requireLobby(room);
            PlayerState player = requirePlayer(room, username);
            player.displayName = normalizedDisplayName;
            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);
        return dto;
    }


    @Override
    public BattleOnlineRoomDto setSpectator(
            String roomCode,
            String username,
            boolean spectator) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requireLobby(room);
            requireHost(room, username);

            PlayerState host = requirePlayer(room, username);

            if (MODE_DEMON_DEFENSE.equals(room.settings.mode) && !spectator) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Host của DIỆT QUỶ NGU điều hành ở chế độ khán giả.");
            }
            host.spectator = spectator;
            host.ready = !spectator;

            resetPlayerMatchState(host);

            host.teamNumber = spectator || room.settings.teamCount < 2
                    ? 0
                    : nextBalancedTeamLocked(room);

            normalizeDoubleActionPlayerLocked(room);

            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto assignPlayerTeam(
            String roomCode,
            String username,
            BattleOnlineTeamAssignmentDto teamDto) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            if (!LOBBY.equals(room.status) && !PLAYING.equals(room.status)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chỉ có thể đổi đội trong lobby hoặc khi trận đang diễn ra.");
            }
            if (PLAYING.equals(room.status)) { requireHost(room, username); }

            if (room.settings.teamCount < 2) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hãy bật chế độ chia đội và lưu thiết lập trước."
                );
            }

            String targetUsername = requireUsername(
                    teamDto != null
                            ? teamDto.getTargetUsername()
                            : null
            );

            boolean requesterIsHost = safe(room.hostUsername).equals(username);
            if (!requesterIsHost && !username.equals(targetUsername)) {
                throw new BattleOnlineException(
                        HttpStatus.FORBIDDEN,
                        "Bạn chỉ có thể tự chọn đội cho chính mình."
                );
            }

            int teamNumber = teamDto != null
                    ? teamDto.getTeamNumber()
                    : 0;

            if (
                teamNumber < 1 ||
                teamNumber > room.settings.teamCount
            ) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Đội được chọn không hợp lệ."
                );
            }

            PlayerState target = requirePlayer(room, targetUsername);

            if (target.spectator) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Khán giả không tham gia đội."
                );
            }

            if (PLAYING.equals(room.status) && MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
                advanceDemonDefenseLocked(room, System.currentTimeMillis());
                if (!PLAYING.equals(room.status) || room.demonDefense == null ||
                        room.demonDefense.isEliminated(target.teamNumber) ||
                        (room.demonDefense.containsTeam(teamNumber) && room.demonDefense.isEliminated(teamNumber))) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Chỉ có thể chuyển giữa các đội còn trong trận.");
                }
                if (target.teamNumber != teamNumber) {
                    int remaining = 0;
                    for (PlayerState member : room.players.values()) {
                        if (member != target && !member.spectator && member.teamNumber == target.teamNumber) { remaining++; }
                    }
                    if (remaining == 0) {
                        throw new BattleOnlineException(HttpStatus.CONFLICT, "Mỗi đội đang thi đấu cần giữ ít nhất một người chơi.");
                    }
                }
            }
            target.teamNumber = teamNumber;
            syncDemonPlayersLocked(room, System.currentTimeMillis());
            normalizeDoubleActionPlayerLocked(room);
            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto kickPlayer(
            String roomCode,
            String username,
            String targetUsername) {

        username = requireUsername(username);
        targetUsername = requireUsername(targetUsername);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requireHost(room, username);

            if (
                !LOBBY.equals(room.status) &&
                !PLAYING.equals(room.status)
            ) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Chỉ có thể kích người chơi trong lobby hoặc khi trận đang diễn ra."
                );
            }

            if (username.equals(targetUsername)) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "HOST không thể tự kích chính mình."
                );
            }

            PlayerState target = room.players.get(targetUsername);

            if (target == null) {
                throw new BattleOnlineException(
                        HttpStatus.NOT_FOUND,
                        "Người chơi không còn ở trong phòng."
                );
            }

            room.players.remove(targetUsername);
            room.kickedUsernames.add(targetUsername);

            /*
             * Xóa mục tiêu vừa bị kích khỏi mọi danh sách skill đang chờ.
             * Nếu không còn đối thủ, lần GET tiếp theo sẽ tự nhả skill.
             */
            for (PlayerState player : room.players.values()) {
                player.pendingSkillTargetUsernames.remove(targetUsername);
                releasePendingSkillWhenNoTargetLocked(room, player);
            }

            normalizeDoubleActionPlayerLocked(room);
            syncDemonPlayersLocked(room, System.currentTimeMillis());
            finishFindMistakesIfEveryoneReadyLocked(room);

            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto randomizeTeams(String roomCode, String username) {
        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;
        synchronized (room) {
            requireHost(room, username);
            if (!LOBBY.equals(room.status) && !PLAYING.equals(room.status)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chỉ có thể chia đội ngẫu nhiên trong lobby hoặc khi trận đang diễn ra.");
            }
            if (room.settings.teamCount < 2) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Hãy bật chế độ chia đội và lưu thiết lập trước.");
            }
            boolean liveDemon = PLAYING.equals(room.status) && MODE_DEMON_DEFENSE.equals(room.settings.mode);
            if (liveDemon) {
                advanceDemonDefenseLocked(room, System.currentTimeMillis());
                if (!PLAYING.equals(room.status) || room.demonDefense == null) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Trận đã kết thúc, không thể chia lại đội.");
                }
            }
            List<Integer> teamNumbers = new ArrayList<Integer>();
            for (int number = 1; number <= room.settings.teamCount; number++) {
                if (!liveDemon || !room.demonDefense.isEliminated(number)) { teamNumbers.add(number); }
            }
            List<PlayerState> participants = new ArrayList<PlayerState>();
            for (PlayerState player : room.players.values()) {
                if (!player.spectator && (!liveDemon || teamNumbers.contains(player.teamNumber))) { participants.add(player); }
            }
            if (participants.isEmpty() || teamNumbers.size() < 2) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Cần có người chơi và ít nhất hai đội để chia ngẫu nhiên.");
            }
            Collections.shuffle(participants, random);
            Collections.shuffle(teamNumbers, random);
            boolean changed = false;
            for (int index = 0; index < participants.size(); index++) {
                if (participants.get(index).teamNumber != teamNumbers.get(index % teamNumbers.size())) { changed = true; break; }
            }
            // Even an identical random draw must produce another arrangement when alternatives exist.
            // Rotating the destination labels preserves balanced counts and never needs partial roster updates.
            int rotation = changed ? 0 : 1;
            for (int index = 0; index < participants.size(); index++) {
                participants.get(index).teamNumber = teamNumbers.get((index + rotation) % teamNumbers.size());
            }
            syncDemonPlayersLocked(room, System.currentTimeMillis());
            dto = snapshotLocked(room, username);
        }
        broadcastGeneric(room);
        return dto;
    }

    @Override
    public BattleOnlineRoomDto setPlayerCarry(String roomCode, String username, String targetUsername,
            com.globits.richy.dto.BattleOnlineCarryDto request) {
        username = requireUsername(username);
        targetUsername = requireUsername(targetUsername);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;
        synchronized (room) {
            requireHost(room, username);
            if (!LOBBY.equals(room.status) && !PLAYING.equals(room.status)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chỉ có thể chọn người gánh đội trong lobby hoặc khi trận đang diễn ra.");
            }
            if (room.settings.teamCount < 2) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Hãy bật chế độ chia đội trước.");
            }
            if (request == null || request.getEnabled() == null) {
                throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Thiếu trạng thái gánh đội.");
            }
            PlayerState target = requirePlayer(room, targetUsername);
            if (target.spectator) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Khán giả không thể gánh đội.");
            }
            normalizeDoubleActionPlayerLocked(room);
            if (request.getEnabled()) { room.settings.doubleActionUsernames.add(targetUsername); }
            else { room.settings.doubleActionUsernames.remove(targetUsername); }
            room.settings.doubleActionUsername = room.settings.doubleActionUsernames.isEmpty()
                    ? null : room.settings.doubleActionUsernames.get(0);
            normalizeDoubleActionPlayerLocked(room);
            dto = snapshotLocked(room, username);
        }
        broadcastGeneric(room);
        return dto;
    }

    @Override
    public BattleOnlineRoomDto updateSettings(
            String roomCode,
            String username,
            BattleOnlineRoomSettingsDto settings) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requireLobby(room);
            requireHost(room, username);

            if (settings == null) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Thiếu cài đặt phòng."
                );
            }

            List<Long> requestedTopicIds =
                    cleanTopicIds(settings.getTopicIds());

            if ("COMPREHENSIVE".equals(settings.getQuestionSource())) {
                List<Long> ids = cleanTopicIds(settings.getExerciseTestIds());
                if (!ids.equals(room.settings.exerciseTestIds) || !isComprehensiveRoom(room) || room.preloadError) {
                    BattleExercisePreload.Plan plan = exercisePreload.plan(ids, room.hostUserId);
                    resetTopicPreloadLocked(room);
                    setExerciseSourceLocked(room, ids, plan);
                    schedulePreload(room.code, 0L);
                }
            } else if (!requestedTopicIds.isEmpty()) {
                Long requestedOwnerUserId =
                        settings.getQuestionOwnerUserId() != null
                                ? settings.getQuestionOwnerUserId()
                                : room.ownerUserId;

                Long resolvedOwnerUserId =
                        resolveQuestionOwnerUserId(
                                room.hostUserId,
                                requestedOwnerUserId
                        );

                List<String> requestedTopicNames =
                        cleanTopicNames(settings.getTopicNames());

                boolean topicsChanged =
                        !requestedTopicIds.equals(room.settings.topicIds) ||
                        !resolvedOwnerUserId.equals(room.ownerUserId) ||
                        "COMPREHENSIVE".equals(room.settings.questionSource);

                room.settings.questionSource = "VOCABULARY";
                room.settings.exerciseTestIds.clear();
                room.settings.topicIds = requestedTopicIds;
                room.settings.topicNames = requestedTopicNames;
                room.ownerUserId = resolvedOwnerUserId;

                if (topicsChanged || room.preloadError) {
                    resetTopicPreloadLocked(room);
                    schedulePreload(room.code, 0L);
                }
            }

            room.settings.mode = isFindMistakesRace(room) ? MODE_LUM_NGAY : normalizeMode(settings.getMode());
            room.settings.shuffleExerciseQuestions = "COMPREHENSIVE".equals(room.settings.questionSource)
                    && !isFindMistakesRace(room) && settings.isShuffleExerciseQuestions();
            room.settings.skillsEnabled = settings.isSkillsEnabled();
            room.settings.disabledSkillTypes = normalizeDisabledSkillTypes(settings.getDisabledSkillTypes());
            room.settings.giftSpawnSeconds = clamp(settings.getGiftSpawnSeconds(), 1, 60);
            room.settings.giftBasePoints = clamp(settings.getGiftBasePoints(), 1, 10000);

            room.settings.questionCount =
                    clamp(
                        settings.getQuestionCount(),
                        MIN_CLASSIC_QUESTIONS,
                        MAX_CLASSIC_QUESTIONS
                    );

            room.settings.secondsPerQuestion =
                    clamp(
                        settings.getSecondsPerQuestion(),
                        MIN_SECONDS_PER_QUESTION,
                        MAX_SECONDS_PER_QUESTION
                    );

            room.settings.guessLevels =
                    normalizeGuessLevels(settings.getGuessLevels());

            room.settings.guessAdvanceMode =
                    normalizeGuessAdvanceMode(settings.getGuessAdvanceMode());

            room.settings.countdownMinutes =
                    clamp(
                        settings.getCountdownMinutes(),
                        MIN_COUNTDOWN_MINUTES,
                        MAX_COUNTDOWN_MINUTES
                    );

            room.settings.wrongAnswerFreezeSeconds =
                    normalizeWrongAnswerFreezeSeconds(
                        settings.getWrongAnswerFreezeSeconds()
                    );

            room.settings.teamCount =
                    MODE_ESCAPE_DUMB_DEMON.equals(room.settings.mode)
                            ? 2
                            : MODE_DEMON_DEFENSE.equals(room.settings.mode)
                                ? Math.max(2, normalizeTeamCount(settings.getTeamCount()))
                                : normalizeTeamCount(settings.getTeamCount());

            normalizeTeamAssignmentsLocked(room);

            room.settings.doubleActionUsernames.clear();
            if (settings.getDoubleActionUsernames() != null) {
                room.settings.doubleActionUsernames.addAll(settings.getDoubleActionUsernames());
                room.settings.doubleActionUsername = null;
            } else {
                room.settings.doubleActionUsername = clean(settings.getDoubleActionUsername());
            }

            ensureDemonHostSpectatorLocked(room);

            normalizeDoubleActionPlayerLocked(room);

            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);

        return dto;
    }


    /* =========================================================
       START / RESTART
       ========================================================= */

    @Override
    public BattleOnlineRoomDto startMatch(
            String roomCode,
            String username) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requireLobby(room);
            requireHost(room, username);

            ensureDemonHostSpectatorLocked(room);
            normalizeTeamAssignmentsLocked(room);
            normalizeDoubleActionPlayerLocked(room);
            validatePlayersCanStartLocked(room);

            if (isComprehensiveRoom(room) && !room.allQuestionsLoaded) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, room.preloadError
                        ? room.preloadErrorMessage
                        : "Đang nạp câu hỏi (" + room.preparedQuestions.size() + "/" + room.totalLessonWords + ").");
            }

            if (
                MODE_GUESS_WORD.equals(room.settings.mode) &&
                eligibleGuessQuestionsLocked(room).isEmpty()
            ) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        room.loadingQuestions
                                ? "Server đang nạp từ phù hợp với mức đã chọn."
                                : "Không có từ phù hợp với mức A1-C2 đã chọn."
                );
            }

            if (
                !MODE_GUESS_WORD.equals(room.settings.mode) &&
                eligiblePreparedQuestionsLocked(room).size() < minimumSourceQuestions(room)
            ) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        room.loadingQuestions
                                ? "Server đang nạp bài. Chờ READY tối thiểu 4 từ rồi START."
                                : "Bài này không đủ 4 câu có 4 đáp án hợp lệ."
                );
            }

            resetScoresLocked(room);
            room.videoSynchronized = hasVideoQuestions(room);
            room.videoPhase = null;
            room.videoPositionSeconds = 0D;
            room.videoQuestionRound = 0L;
            room.videoReview = null;
            room.videoDemonPausedAt = 0L;
            room.videoDemonPauseMillis = 0L;
            room.questionTimerPaused = false;
            room.questionTimerRemainingMillis = 0L;
            room.giftOpening = false;
            room.giftOpeningEndsAt = 0L;
            room.videoRevision++;
            room.battleResultsSaved = false;
            room.battleAttemptId = UUID.randomUUID().toString();
            room.recentEvents.clear();

            if (isFindMistakesRace(room)) {
                startFindMistakesRaceLocked(room);
            } else if (MODE_GUESS_WORD.equals(room.settings.mode)) {
                startGuessWordLocked(room);
            } else if (isCountdownLikeMode(room.settings.mode)) {
                startCountdownLocked(room);
            } else {
                startClassicLocked(room);
            }

            cancelLobbyExpirationTimer(room.code);

            room.startedAt = System.currentTimeMillis();
            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto restartMatch(
            String roomCode,
            String username) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requireHost(room, username);

            if (room.adminTerminated) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Phòng đã được ADMIN kết thúc. Hãy tạo phòng mới.");
            }

            if (!FINISHED.equals(room.status)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Chỉ có thể tạo trận mới sau khi trận hiện tại kết thúc."
                );
            }

            cancelFinishedExpirationTimer(room.code);
            room.finishedExpiresAt = 0L;
            cancelClassicTimer(room.code);
            cancelGuessRevealTimer(room.code);
            cancelMatchTimer(room.code);

            room.status = LOBBY;
            room.startedAt = 0L;
            room.videoSynchronized = false;
            room.videoPhase = null;
            room.videoRevision++;
            room.demonDefense = null;
            room.giftDrop = null;
            room.giftLightning = null;
            room.giftOpening = false;
            room.giftOpeningEndsAt = 0L;
            room.questionTimerPaused = false;
            room.questionTimerRemainingMillis = 0L;
            room.lastDemonSummaryAt = 0L;
            room.lastDemonWarningKey = "";
            ensureDemonHostSpectatorLocked(room);
            room.battleResultsSaved = false;
            room.battleAttemptId = UUID.randomUUID().toString();

            room.classicQuestions.clear();
            room.classicQuestionIndex = -1;
            room.kickedUsernames.clear();

            room.questionEndsAt = 0L;
            room.matchEndsAt = 0L;
            room.dumbBallPosition = 0;
            room.dumbBallMaxDistance =
                    calculateDumbBallMaxDistance(room);
            room.settings.doubleActionUsername = null;
            room.settings.doubleActionUsernames.clear();
            room.lastGuessWord = null;
            room.lastGuessMeaning = null;
            room.lastGuessSequence = 0L;
            room.lastGuessAnswers.clear();
            room.guessPhase = GUESS_PHASE_QUESTION;
            room.guessAnswerRevealed = false;
            room.guessReviewEndsAt = 0L;

            for (PlayerState player : room.players.values()) {
                resetPlayerMatchState(player);
                player.ready = !player.spectator;
            }

            /*
             * Nếu preload chưa xong vì trận trước kết thúc sớm,
             * tiếp tục nạp trong lobby.
             */
            if (!room.allQuestionsLoaded && !room.loadingQuestions) {
                schedulePreload(room.code, 50L);
            }

            scheduleLobbyExpiration(room.code);
            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);

        return dto;
    }


    @Override
    public BattleOnlineRoomDto extendMatchTime(String roomCode, String username) {
        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto result;
        synchronized (room) {
            requireHost(room, username);
            requirePlaying(room);
            long now = System.currentTimeMillis();
            if (room.giftOpening) {
                if (now >= room.giftOpeningEndsAt) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Vòng bóc trứng đã hết giờ.");
                }
                room.giftOpeningEndsAt += 60000L;
                if (room.giftLightning != null) { room.giftLightning.extendTo(room.giftOpeningEndsAt); }
                room.matchEndsAt = room.giftOpeningEndsAt;
                scheduleMatchFinish(room, room.matchEndsAt);
            } else if (room.videoSynchronized || !isCountdownLikeMode(room.settings.mode)) {
                if ((room.videoSynchronized && !"ANSWERING".equals(room.videoPhase)) ||
                        (MODE_GUESS_WORD.equals(room.settings.mode) && !GUESS_PHASE_QUESTION.equals(room.guessPhase)) ||
                        (!room.questionTimerPaused && now >= room.questionEndsAt)) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Chỉ cộng giờ khi câu hỏi đang mở.");
                }
                if (room.questionTimerPaused) {
                    room.questionTimerRemainingMillis += 10000L;
                } else {
                    room.questionEndsAt += 10000L;
                    long grace = classicTimeoutGraceLocked(room) + 80L;
                    scheduleClassicAdvance(room.code, room.classicQuestionIndex, room.questionEndsAt - now + grace);
                }
                if (room.videoSynchronized) { room.videoRevision++; }
            } else {
                if (now >= room.matchEndsAt) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Trận đấu đã hết giờ.");
                }
                room.matchEndsAt += 60000L;
                if (room.giftLightning != null) { room.giftLightning.extendTo(room.matchEndsAt); }
                scheduleMatchFinish(room, room.matchEndsAt);
            }
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room);
        return result;
    }

    @Override
    public BattleOnlineRoomDto finishMatch(String roomCode, String username) {
        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto result;
        synchronized (room) {
            requireHost(room, username);
            requirePlaying(room);
            if (room.findMistakesQuestion != null && !room.giftOpening &&
                    System.currentTimeMillis() - room.matchEndsAt < matchAutoSubmitGraceLocked(room)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chờ mọi học sinh sửa đúng hết hoặc hết giờ mới bóc trứng.");
            }
            finishMatchLocked(room);
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room);
        return result;
    }

    private void startClassicLocked(RoomState room) {
        int requested =
                clamp(
                    room.settings.questionCount,
                    MIN_CLASSIC_QUESTIONS,
                    MAX_CLASSIC_QUESTIONS
                );

        List<QuestionState> prepared =
                eligiblePreparedQuestionsLocked(room);

        if (
            requested > prepared.size() &&
            !room.allQuestionsLoaded
        ) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "CLASSIC cần " +
                    requested +
                    " câu nhưng server mới READY " +
                    prepared.size() +
                    "/" +
                    displayTotal(room) +
                    ". Chờ preload thêm một chút."
            );
        }

        int target =
                Math.min(
                    requested,
                    prepared.size()
                );

        if (!isExerciseQuestionOrderFixed(room)) { Collections.shuffle(prepared, random); }

        room.classicQuestions.clear();

        for (QuestionState question : prepared) {
            if (
                room.classicQuestions.size() >=
                target
            ) {
                break;
            }

            room.classicQuestions.add(
                    copyQuestionState(question)
            );
        }

        if (room.classicQuestions.isEmpty()) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Không tạo được câu hỏi CLASSIC từ bài đã chọn."
            );
        }

        room.status = PLAYING;
        room.classicQuestionIndex = 0;
        room.matchEndsAt = 0L;

        startClassicQuestionLocked(room);
    }


    private void startGuessWordLocked(RoomState room) {
        int requested = clamp(
                room.settings.questionCount,
                MIN_CLASSIC_QUESTIONS,
                MAX_CLASSIC_QUESTIONS
        );

        List<QuestionState> eligible = eligibleGuessQuestionsLocked(room);

        if (requested > eligible.size() && !room.allQuestionsLoaded) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "GUESS THE WORD cần " + requested +
                    " từ nhưng server mới nạp được " + eligible.size() +
                    " từ phù hợp. Chờ preload thêm một chút."
            );
        }

        if (!isExerciseQuestionOrderFixed(room)) { Collections.shuffle(eligible, random); }
        room.classicQuestions.clear();

        int target = Math.min(requested, eligible.size());
        for (int index = 0; index < target; index++) {
            room.classicQuestions.add(copyQuestionState(eligible.get(index)));
        }

        if (room.classicQuestions.isEmpty()) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Không có từ phù hợp để chơi GUESS THE WORD."
            );
        }

        room.status = PLAYING;
        room.classicQuestionIndex = 0;
        room.matchEndsAt = 0L;
        room.lastGuessWord = null;
        room.lastGuessMeaning = null;
        room.lastGuessSequence = 0L;
        room.lastGuessAnswers.clear();
        room.guessPhase = GUESS_PHASE_QUESTION;
        room.guessAnswerRevealed = false;
        room.guessReviewEndsAt = 0L;
        startClassicQuestionLocked(room);
    }


    private boolean isComprehensiveRoom(RoomState room) {
        return "COMPREHENSIVE".equals(room.settings.questionSource);
    }

    private boolean isFindMistakesRace(RoomState room) {
        return isComprehensiveRoom(room) && room.exerciseQuestionPlan != null && room.exerciseQuestionPlan.isFindMistakesRace();
    }

    private int minimumSourceQuestions(RoomState room) { return isComprehensiveRoom(room) ? 1 : 4; }

    private boolean isExerciseQuestionOrderFixed(RoomState room) {
        return hasVideoQuestions(room) || ("COMPREHENSIVE".equals(room.settings.questionSource) && !room.settings.shuffleExerciseQuestions);
    }

    private boolean hasVideoQuestions(RoomState room) {
        if (isFindMistakesRace(room)) { return false; }
        for (QuestionState question : room.preparedQuestions.values()) {
            if (videoContent(question) != null) { return true; }
        }
        return false;
    }

    private com.globits.richy.dto.BattleOnlineExerciseDto videoContent(QuestionState question) {
        if (question == null || question.exercise == null || isBlank(question.exercise.content.videoUrl)) { return null; }
        return question.exercise.content;
    }

    private List<QuestionState> eligibleGuessQuestionsLocked(RoomState room) {
        if ("COMPREHENSIVE".equals(room.settings.questionSource)) { return eligiblePreparedQuestionsLocked(room); }
        List<QuestionState> result = new ArrayList<QuestionState>();
        Set<String> levels = new LinkedHashSet<String>(room.settings.guessLevels);

        for (QuestionForGamesDto source : room.rawQuestions.values()) {
            if (source == null || source.getId() == null ||
                isBlank(source.getQuestion()) || isBlank(source.getMotherTongue())) {
                continue;
            }

            String playableText = guessPlayableText(source.getQuestion());
            if (isBlank(playableText)) {
                continue;
            }

            String level = normalizeGuessLevel(source.getLevel());
            if (!levels.contains(level)) {
                continue;
            }

            QuestionState question = new QuestionState();
            question.id = source.getId();
            question.question = clean(source.getMotherTongue());
            question.correctText = playableText;
            question.meaning = clean(source.getMotherTongue());
            question.pronounce = null;
            question.level = level;
            result.add(question);
        }

        return result;
    }


    private boolean isSelectedLevelLocked(RoomState room, String value) {
        String level = normalizeGuessLevel(value);
        if (isBlank(level)) {
            return room.settings.guessLevels.size() >= allGuessLevels().size();
        }
        return room.settings.guessLevels.contains(level);
    }


    private List<QuestionState> eligiblePreparedQuestionsLocked(RoomState room) {
        List<QuestionState> result = new ArrayList<QuestionState>();
        for (QuestionState question : room.preparedQuestions.values()) {
            if (question != null && (question.exercise != null || isSelectedLevelLocked(room, question.level))) {
                result.add(question);
            }
        }
        return result;
    }


    private int availableLevelWordCountLocked(RoomState room) {
        if ("COMPREHENSIVE".equals(room.settings.questionSource)) { return room.preparedQuestions.size(); }
        int count = 0;
        for (QuestionForGamesDto question : room.rawQuestions.values()) {
            if (question != null && isSelectedLevelLocked(room, question.getLevel())) {
                count += 1;
            }
        }
        return count;
    }


    private void startFindMistakesRaceLocked(RoomState room) {
        List<BattleExerciseQuestions.Turn> parts = new ArrayList<>();
        for (QuestionState question : room.preparedQuestions.values()) {
            if (question.exercise != null && question.exercise.isFindMistakes()) { parts.add(question.exercise); }
        }
        BattleExerciseQuestions.Turn exercise = BattleExerciseQuestions.findMistakesRace(parts);
        QuestionState question = new QuestionState();
        question.id = exercise.id;
        question.question = exercise.prompt;
        question.meaning = exercise.prompt;
        question.exercise = exercise;
        room.findMistakesQuestion = question;
        room.lumLuckyAppearance = battleMusicConfigService != null && "LIGHTNING".equals(battleMusicConfigService.getLumLuckyAppearance())
                ? "LIGHTNING" : "PUMPKIN";
        room.status = PLAYING;
        room.matchEndsAt = System.currentTimeMillis() + room.settings.countdownMinutes * 60000L;
        scheduleMatchFinish(room, room.matchEndsAt);
    }

    private void startCountdownLocked(RoomState room) {
        int requested = clamp(
                room.settings.questionCount,
                MIN_CLASSIC_QUESTIONS,
                MAX_CLASSIC_QUESTIONS
        );

        List<QuestionState> eligible = eligiblePreparedQuestionsLocked(room);
        if (requested > eligible.size() && !room.allQuestionsLoaded) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "Mode này cần " + requested +
                    " từ nhưng server mới nạp được " + eligible.size() +
                    " từ phù hợp. Chờ preload thêm một chút."
            );
        }

        if (!isExerciseQuestionOrderFixed(room)) { Collections.shuffle(eligible, random); }
        room.countdownQuestionIds.clear();
        int target = Math.min(requested, eligible.size());
        for (int index = 0; index < target; index++) {
            room.countdownQuestionIds.add(eligible.get(index).id);
        }

        if (room.countdownQuestionIds.isEmpty()) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Không có từ phù hợp với mức A1-C2 đã chọn."
            );
        }

        String lumLuckyAppearance = MODE_LUM_NGAY.equals(room.settings.mode) && battleMusicConfigService != null
                && "LIGHTNING".equals(battleMusicConfigService.getLumLuckyAppearance()) ? "LIGHTNING" : "PUMPKIN";
        room.status = PLAYING;

        room.classicQuestions.clear();
        room.classicQuestionIndex = -1;
        room.questionEndsAt = 0L;
        room.questionTimerPaused = false;
        room.questionTimerRemainingMillis = 0L;
        room.giftOpening = false;
        room.giftOpeningEndsAt = 0L;

        long matchStartsAt = System.currentTimeMillis();
        long matchDurationMs =
                (
                    room.settings.countdownMinutes *
                    60L *
                    1000L
                );

        room.matchEndsAt = matchStartsAt + matchDurationMs;
        if (room.videoSynchronized) {
            // Video playback and the teacher's answer windows determine the match length.
            room.matchEndsAt = Long.MAX_VALUE;
            for (int index = 0; index < target; index++) {
                room.classicQuestions.add(copyQuestionState(eligible.get(index)));
            }
            room.classicQuestionIndex = 0;
        }
        if (MODE_LUM_NGAY.equals(room.settings.mode)) {
            room.lumLuckyAppearance = lumLuckyAppearance;
            room.giftDrop = new GiftDropGame(room.settings.giftBasePoints, random, enabledEggSkillsLocked(room));
            room.giftLightning = room.videoSynchronized ? null : new GiftLightningGame(matchStartsAt, room.matchEndsAt, random);
        }
        room.passwordResetAvailableAt =
                matchStartsAt + (matchDurationMs / 2L);

        buildCountdownSkillPlanLocked(room);

        if (MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
            Map<Integer, Integer> members = new LinkedHashMap<Integer, Integer>();
            for (PlayerState member : room.players.values()) {
                if (!member.spectator) {
                    Integer count = members.get(member.teamNumber);
                    members.put(member.teamNumber, count == null ? 1 : count + 1);
                }
            }
            room.demonDefense = new DemonDefenseGame(matchStartsAt, members);
        }

        for (PlayerState player : room.players.values()) {
            if (player.spectator) {
                resetPlayerMatchState(player);
                continue;
            }

            player.pendingWordIds.clear();
            player.uniqueWordIds.clear();
            player.countdownReviewQuestions.clear();
            player.currentQuestion = null;
            player.currentQuestionSequence = 0L;

            refillCountdownPendingLocked(
                    room,
                    player
            );

            if (MODE_MONEY_BEG.equals(room.settings.mode)) {
                preparePasswordSelectionLocked(player);
            }

            if (player.connected) {
                assignNextCountdownQuestionLocked(
                        room,
                        player
                );
            }
        }

        if (room.videoSynchronized) {
            startClassicQuestionLocked(room);
        } else { scheduleMatchFinish(room, room.matchEndsAt); }
        syncDemonPlayersLocked(room, System.currentTimeMillis());
        if (room.demonDefense != null) { scheduleDemonTick(room); }
    }


    /* =========================================================
       ANSWER
       ========================================================= */

    @Override
    public BattleOnlineAnswerResultDto answer(
            String roomCode,
            String username,
            BattleOnlineAnswerDto answerDto) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);

        if (isFindMistakesRace(room)) {
            return answerFindMistakesRace(room, username, answerDto);
        }

        if (MODE_GUESS_WORD.equals(room.settings.mode)) {
            return answerGuessWord(room, username, answerDto);
        }

        if (isCountdownLikeMode(room.settings.mode)) {
            return answerCountdown(
                    room,
                    username,
                    answerDto
            );
        }

        return answerClassic(
                room,
                username,
                answerDto
        );
    }

    private BattleOnlineAnswerResultDto answerFindMistakesRace(RoomState room, String username, BattleOnlineAnswerDto dto) {
        BattleOnlineAnswerResultDto result = new BattleOnlineAnswerResultDto();
        synchronized (room) {
            requirePlaying(room);
            PlayerState player = requirePlayer(room, username);
            requireActivePlayer(player);
            long now = System.currentTimeMillis();
            QuestionState question = room.findMistakesQuestion;
            if (room.giftOpening || (now >= room.matchEndsAt && !isTimelyAutoSubmission(dto, question, now, room.matchEndsAt))) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Vòng sửa lỗi đã kết thúc.");
            }
            validateAnswerDto(dto, question, 1L);
            if (player.findMistakesRank > 0) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn đã hoàn thành. Hãy chờ vòng bóc trứng.");
            }
            int correctCount = question.exercise.correctFindMistakes(dto.getExerciseAnswers());
            int total = question.exercise.content.items.size();
            boolean complete = correctCount == total;
            if (complete) {
                player.findMistakesRank = ++room.lastFindMistakesRank;
                player.correctCount = total;
                finishFindMistakesIfEveryoneReadyLocked(room);
            }
            fillAnswerResult(result, player, complete, 0D, false, false);
            result.setFindMistakesCorrect(correctCount);
            result.setFindMistakesTotal(total);
            result.setMessage(complete ? "Đã sửa đúng hết. Hạng " + player.findMistakesRank + "."
                    : "Sửa đúng " + correctCount + "/" + total + " lỗi. Bạn có thể sửa tiếp rồi nộp lại.");
            result.setRoom(snapshotLocked(room, username));
        }
        if (result.isCorrect()) { broadcastGeneric(room); }
        return result;
    }

    private void finishFindMistakesIfEveryoneReadyLocked(RoomState room) {
        if (room.findMistakesQuestion != null && PLAYING.equals(room.status) && !room.giftOpening
                && room.players.values().stream().filter(player -> !player.spectator).allMatch(player -> player.findMistakesRank > 0)) {
            finishMatchLocked(room);
        }
    }


    private BattleOnlineAnswerResultDto answerGuessWord(
            RoomState room,
            String username,
            BattleOnlineAnswerDto answerDto) {

        BattleOnlineAnswerResultDto result = new BattleOnlineAnswerResultDto();
        boolean advanceSoon;
        int expectedIndex;

        synchronized (room) {
            requirePlaying(room);
            if (room.videoSynchronized) { requireVideoAnswerWindowLocked(room, answerDto); }
            PlayerState player = requirePlayer(room, username);
            requireActivePlayer(player);
            QuestionState question = currentClassicQuestionLocked(room);
            long now = System.currentTimeMillis();
            boolean autoSubmitted =
                    answerDto != null && answerDto.isAutoSubmitted();
            long answerDeadline =
                    room.questionEndsAt +
                    (autoSubmitted ? AUTO_SUBMIT_GRACE_MS : 0L);

            if (!GUESS_PHASE_QUESTION.equals(room.guessPhase) ||
                question == null || (!room.questionTimerPaused && now > answerDeadline)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Câu hỏi đã hết giờ."
                );
            }

            if (answerDto == null || answerDto.getQuestionId() == null ||
                !answerDto.getQuestionId().equals(question.id) ||
                answerDto.getQuestionSequence() != room.classicQuestionIndex + 1L) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Câu trả lời không còn khớp với câu hiện tại."
                );
            }

            if (player.answeredClassicIndex == room.classicQuestionIndex) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Bạn đã trả lời câu này rồi."
                );
            }

            String submitted = clean(answerDto.getAnswerText());
            if (question.exercise != null) { submitted = exerciseSubmissionSummary(question, answerDto); }
            if (submitted.length() == 0 && question.exercise == null) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Hãy nhập đầy đủ từ tiếng Anh."
                );
            }

            int correctedMistakes = gradeFindMistakes(question, answerDto);
            boolean correct = correctedMistakes >= 0 ? correctedMistakes == question.exercise.content.items.size()
                    : question.exercise != null ? question.exercise.grade(answerDto.getExerciseAnswers())
                    : normalizeGuessAnswer(submitted).equals(normalizeGuessAnswer(question.correctText));
            player.connected = true;
            player.answeredClassicIndex = room.classicQuestionIndex;
            if (room.videoSynchronized) { room.videoRevision++; }

            int correctOrder = 0;
            double scoreDelta;
            if (correct) {
                room.classicCorrectAnswerCount += 1;
                correctOrder = room.classicCorrectAnswerCount;
                scoreDelta = applyClassicSpeedScore(player, correctOrder);
            } else {
                recordWrongWordLocked(player, question, submitted);
                scoreDelta = applyScore(
                        player,
                        false,
                        false,
                        now
                );
            }

            scoreDelta = addFindMistakesPoints(player, correctedMistakes, correct, scoreDelta);
            scoreDelta = applyDoubleActionScoreLocked(room, player, scoreDelta);

            GuessAnswerState answer = new GuessAnswerState();
            answer.username = player.username;
            answer.displayName = displayName(player);
            answer.answer = submitted;
            answer.correct = correct;
            answer.correctOrder = correctOrder;
            answer.scoreDelta = scoreDelta;
            room.currentGuessAnswers.put(player.username, answer);
            if (room.videoSynchronized) { room.currentClassicAnswers.put(player.username, new ClassicAnswerState(submitted, correct)); }

            fillAnswerResult(result, player, correct, scoreDelta, false, false);
            if (correct) {
                result.setMessage(
                        correctOrder == 1
                                ? "CHÍNH XÁC! NHANH NHẤT: +" + formatScore(scoreDelta) + " điểm."
                                : "CHÍNH XÁC! +" + formatScore(scoreDelta) + " điểm."
                );
            } else {
                result.setMessage("CHƯA ĐÚNG. Đáp án sẽ hiện khi hết giờ.");
            }
            describeFindMistakesGrade(result, question, correctedMistakes, scoreDelta);

            expectedIndex = room.classicQuestionIndex;
            advanceSoon = !room.videoSynchronized && allConnectedClassicAnsweredLocked(room);
            if (room.videoSynchronized) {
                completeVideoAnswerLocked(room, result);
                result.setRoom(snapshotLocked(room, username));
            }
        }

        broadcastGeneric(room);

        /*
         * Không bắt cả phòng chờ hết đồng hồ: khi toàn bộ người đang chơi
         * đã nộp, kết thúc câu sớm. HOST_CONTROL sẽ chuyển sang WAITING_HOST
         * để host có thể hiện đáp án; AUTO sẽ hiện đáp án 3 giây.
         */
        if (advanceSoon) {
            scheduleClassicAdvance(
                    room.code,
                    expectedIndex,
                    250L
            );
        }

        return result;
    }


    @Override
    public BattleOnlineRoomDto revealGuessLetter(
            String roomCode,
            String username,
            BattleOnlineRevealLetterDto revealDto) {

        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto result;

        synchronized (room) {
            requirePlaying(room);
            requireHost(room, username);

            if (!MODE_GUESS_WORD.equals(room.settings.mode)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Chỉ GUESS THE WORD mới có thể mở chữ cái."
                );
            }

            if (!GUESS_PHASE_QUESTION.equals(room.guessPhase)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Câu hỏi đã kết thúc."
                );
            }

            QuestionState question = currentClassicQuestionLocked(room);
            int index = revealDto != null ? revealDto.getIndex() : -1;
            if (question == null || question.exercise != null || index < 0 || index >= question.correctText.length() ||
                !Character.isLetterOrDigit(question.correctText.charAt(index))) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Vị trí chữ cái không hợp lệ."
                );
            }

            room.revealedGuessIndices.add(index);
            result = snapshotLocked(room, username);
        }

        broadcastGeneric(room);
        return result;
    }


    @Override
    public BattleOnlineRoomDto revealGuessAnswer(
            String roomCode,
            String username) {

        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto result;

        synchronized (room) {
            requirePlaying(room);
            requireHost(room, username);

            if (!MODE_GUESS_WORD.equals(room.settings.mode) ||
                !GUESS_ADVANCE_HOST_CONTROL.equals(room.settings.guessAdvanceMode) ||
                !GUESS_PHASE_WAITING_HOST.equals(room.guessPhase)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Chỉ có thể hiện đáp án khi GUESS THE WORD đang chờ HOST."
                );
            }

            room.guessAnswerRevealed = true;
            result = snapshotLocked(room, username);
        }

        broadcastGeneric(room);
        return result;
    }


    @Override
    public BattleOnlineRoomDto nextGuessQuestion(
            String roomCode,
            String username) {

        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto result;

        synchronized (room) {
            requirePlaying(room);
            requireHost(room, username);

            if (!MODE_GUESS_WORD.equals(room.settings.mode) ||
                !GUESS_ADVANCE_HOST_CONTROL.equals(room.settings.guessAdvanceMode) ||
                !GUESS_PHASE_WAITING_HOST.equals(room.guessPhase)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Chưa thể chuyển sang câu tiếp theo."
                );
            }

            advanceGuessQuestionLocked(room);
            result = snapshotLocked(room, username);
        }

        broadcastGeneric(room);
        return result;
    }


    private BattleOnlineAnswerResultDto answerClassic(
            RoomState room,
            String username,
            BattleOnlineAnswerDto answerDto) {

        BattleOnlineAnswerResultDto result =
                new BattleOnlineAnswerResultDto();

        synchronized (room) {
            requirePlaying(room);
            if (room.videoSynchronized) { requireVideoAnswerWindowLocked(room, answerDto); }

            PlayerState player =
                    requirePlayer(room, username);

            requireActivePlayer(player);

            QuestionState question =
                    currentClassicQuestionLocked(room);

            if (question == null) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Không có câu hỏi hiện tại."
                );
            }

            long now = System.currentTimeMillis();
            if (room.classicAnswerRevealed || (!room.questionTimerPaused && now > room.questionEndsAt &&
                    !isTimelyAutoSubmission(answerDto, question, now, room.questionEndsAt))) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Câu hỏi đã hết giờ."
                );
            }

            validateAnswerDto(
                    answerDto,
                    question,
                    room.classicQuestionIndex + 1L
            );

            if (
                player.answeredClassicIndex ==
                room.classicQuestionIndex
            ) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Bạn đã trả lời câu này rồi."
                );
            }

            int correctedMistakes = gradeFindMistakes(question, answerDto);
            boolean correct = correctedMistakes >= 0 ? correctedMistakes == question.exercise.content.items.size() : question.exercise != null
                    ? question.exercise.grade(answerDto.getExerciseAnswers())
                    : normalizeAnswerKey(answerDto.getAnswerKey()).equals(question.correctKey);

            player.connected = true;

            if (
                MODE_MONEY_BEG.equals(room.settings.mode) &&
                player.passwordSelectionRequired
            ) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hãy chọn mật khẩu của bạn trước khi trả lời."
                );
            }

            if (player.pendingPasswordGuessTargetUsername != null) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hãy đoán mật khẩu của người đã chọn trước khi trả lời tiếp."
                );
            }
            player.answeredClassicIndex =
                    room.classicQuestionIndex;
            if (room.videoSynchronized) { room.videoRevision++; }

            int correctOrder = 0;
            double scoreDelta;

            if (correct) {
                /*
                 * Mọi request CLASSIC đều đi qua synchronized(room),
                 * nên thứ tự này chính là thứ tự backend nhận đáp án
                 * đúng và được đồng bộ cho toàn bộ phòng.
                 */
                room.classicCorrectAnswerCount += 1;
                correctOrder =
                        room.classicCorrectAnswerCount;

                scoreDelta = applyClassicSpeedScore(
                        player,
                        correctOrder
                );
            } else {
                recordWrongWordLocked(
                        player,
                        question,
                        (question.exercise == null ? findAnswerText(question, answerDto.getAnswerKey()) : exerciseSubmissionSummary(question, answerDto))
                );
                scoreDelta = applyScore(
                        player,
                        false,
                        false,
                        System.currentTimeMillis()
                );
            }

            scoreDelta = addFindMistakesPoints(player, correctedMistakes, correct, scoreDelta);
            scoreDelta = applyDoubleActionScoreLocked(room, player, scoreDelta);

            fillAnswerResult(
                    result,
                    player,
                    correct,
                    scoreDelta,
                    false,
                    false
            );

            if (room.videoSynchronized || MODE_CLASSIC.equals(room.settings.mode)) {
                String selected = question.exercise != null ? exerciseSubmissionSummary(question, answerDto)
                        : normalizeAnswerKey(answerDto.getAnswerKey()) + ". " + findAnswerText(question, answerDto.getAnswerKey());
                room.currentClassicAnswers.put(player.username, new ClassicAnswerState(selected, correct));
            }

            if (correct) {
                if (correctOrder == 1) {
                    result.setMessage(
                            "CHÍNH XÁC! NHANH NHẤT: +" + formatScore(scoreDelta) + " điểm."
                    );
                } else if (correctOrder == 2) {
                    result.setMessage(
                            "CHÍNH XÁC! HẠNG TỐC ĐỘ 2: +" + formatScore(scoreDelta) + " điểm."
                    );
                } else {
                    result.setMessage(
                            "CHÍNH XÁC! +" + formatScore(scoreDelta) + " điểm."
                    );
                }
            }

            describeFindMistakesGrade(result, question, correctedMistakes, scoreDelta);
            if (room.videoSynchronized) {
                completeVideoAnswerLocked(room, result);
                result.setRoom(snapshotLocked(room, username));
            } else {
                completeQuestionIfAllAnsweredLocked(room);
            }
        }

        broadcastGeneric(room);
        return result;
    }


    private BattleOnlineAnswerResultDto answerCountdown(
            RoomState room,
            String username,
            BattleOnlineAnswerDto answerDto) {

        BattleOnlineAnswerResultDto result =
                new BattleOnlineAnswerResultDto();

        synchronized (room) {
            requirePlaying(room);

            if (room.giftOpening) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Phần trả lời đã kết thúc. Hãy dùng lượt bóc trứng của bạn.");
            }

            long now = System.currentTimeMillis();

            if (room.videoSynchronized) { requireVideoAnswerWindowLocked(room, answerDto); }

            advanceDemonDefenseLocked(room, now);
            requirePlaying(room);

            PlayerState player = requirePlayer(room, username);
            requireActivePlayer(player);
            boolean afterMatchDeadline = !room.videoSynchronized && now >= room.matchEndsAt;
            if (afterMatchDeadline && (matchAutoSubmitGraceLocked(room) == 0L ||
                    !isTimelyAutoSubmission(answerDto, player.currentQuestion, now, room.matchEndsAt))) {
                finishMatchAfterGraceLocked(room, now);
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hết thời gian trận."
                );
            }

            requireLivingDemonPlayerLocked(room, player);

            if (room.videoSynchronized && (player.answeredClassicIndex == room.classicQuestionIndex ||
                    player.passwordSelectionRequired || player.pendingPasswordGuessTargetUsername != null)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn đã nộp câu này hoặc cần hoàn thành thao tác đang chờ.");
            }

            player.connected = true;

            clearExpiredWrongAnswerPenaltyLocked(player, now);

            if (now < player.wrongAnswerPenaltyUntil) {
                long seconds = Math.max(
                        1L,
                        (player.wrongAnswerPenaltyUntil - now + 999L) / 1000L
                );

                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Bạn đang xem lại câu vừa sai. Còn " + seconds + " giây."
                );
            }

            if (player.pendingSkillType != null) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hãy chọn người chơi để dùng skill trước khi trả lời câu tiếp theo."
                );
            }

            if (now < player.frozenUntil) {
                long seconds = Math.max(
                        1L,
                        (player.frozenUntil - now + 999L) / 1000L
                );

                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Bạn đang bị đóng băng. Còn " + seconds + " giây."
                );
            }

            if (player.currentQuestion == null) {
                assignNextCountdownQuestionLocked(
                        room,
                        player
                );
            }

            QuestionState question =
                    player.currentQuestion;

            if (question == null) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Server chưa có câu tiếp theo. Vui lòng thử lại."
                );
            }

            validateAnswerDto(
                    answerDto,
                    question,
                    player.currentQuestionSequence
            );

            int correctedMistakes = gradeFindMistakes(question, answerDto);
            boolean correct = correctedMistakes >= 0 ? correctedMistakes == question.exercise.content.items.size() : question.exercise != null
                    ? question.exercise.grade(answerDto.getExerciseAnswers())
                    : normalizeAnswerKey(answerDto.getAnswerKey()).equals(question.correctKey);
            boolean partiallyCorrect = correctedMistakes > 0 && !correct;

            if (room.videoSynchronized) {
                player.answeredClassicIndex = room.classicQuestionIndex; room.videoRevision++;
                String selected = question.exercise != null ? exerciseSubmissionSummary(question, answerDto)
                        : normalizeAnswerKey(answerDto.getAnswerKey()) + ". " + findAnswerText(question, answerDto.getAnswerKey());
                room.currentClassicAnswers.put(player.username, new ClassicAnswerState(selected, correct));
            }

            if (!correct) {
                recordWrongWordLocked(
                        player,
                        question,
                        (question.exercise == null ? findAnswerText(question, answerDto.getAnswerKey()) : exerciseSubmissionSummary(question, answerDto))
                );
                if (!partiallyCorrect) {
                    applyWrongAnswerPenaltyLocked(room, player, question,
                            question.exercise == null ? answerDto.getAnswerKey() : exerciseSubmissionSummary(question, answerDto), now);
                }
            }

            updateCountdownReviewStateLocked(
                    player,
                    question,
                    correct
            );

            String earnedSkill =
                    correct && !MODE_LUM_NGAY.equals(room.settings.mode) && isSkillEnabledLocked(room, player.currentSkillType)
                            ? player.currentSkillType
                            : null;

            if (correct && MODE_LUM_NGAY.equals(room.settings.mode)) {
                player.giftCredits++;
                player.giftCreditVersion++;
                if (room.giftDrop != null) { room.giftDrop.recordCorrectAnswer(player.username); }
            }

            boolean fireBoostApplied =
                    correct &&
                    now < player.burningUntil;

            if (!partiallyCorrect) {
                applyDumbBallAnswerLocked(room, player, correct, fireBoostApplied);
            }

            boolean demonMode = MODE_DEMON_DEFENSE.equals(room.settings.mode);
            double scoreDelta;
            if (demonMode || MODE_LUM_NGAY.equals(room.settings.mode)) {
                if (correct) {
                    player.streak++;
                    player.correctCount++;
                } else if (!partiallyCorrect) {
                    player.streak = demonMode ? DemonDefenseGame.wrongAnswerStreak(player.streak) : 0;
                    player.wrongCount++;
                }
                scoreDelta = 0D;
            } else {
                scoreDelta = applyScore(player, correct, !partiallyCorrect, now);
            }

            DemonDefenseGame.ShotResult demonShot = null;
            if (demonMode) {
                long gameAt = Math.min(now, room.matchEndsAt);
                syncDemonPlayersLocked(room, gameAt);
                if (correct) {
                    demonShot = room.demonDefense.shoot(player.teamNumber, player.username, player.streak,
                            demonGameTime(room, gameAt), isDoubleActionPlayerLocked(room, player));
                    scoreDelta = demonShot.points;
                    player.score += scoreDelta;
                    if (demonShot.rescued) { player.demonRescues++; }
                }
                room.demonDefense.rollBag(player.username, random);
            }

            scoreDelta = addFindMistakesPoints(player, correctedMistakes, correct && !demonMode && !MODE_LUM_NGAY.equals(room.settings.mode), scoreDelta);
            int scoreMultiplier = correct && !MODE_DEMON_DEFENSE.equals(room.settings.mode) && !MODE_LUM_NGAY.equals(room.settings.mode)
                    ? scoreMultiplierForCurrentQuestion(room, player)
                    : 1;
            scoreDelta = applyScoreMultiplierLocked(
                    room,
                    player,
                    scoreDelta,
                    scoreMultiplier
            );

            if (!MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
                scoreDelta = applyDoubleActionScoreLocked(room, player, scoreDelta);
            }

            boolean fireActivated =
                    SKILL_FIRE_UP.equals(earnedSkill);
            int redistributedPoints = 0;
            if (SKILL_REDISTRIBUTE_SCORE.equals(earnedSkill)) {
                if (!afterMatchDeadline) { redistributedPoints = activateScoreRedistributionLocked(room, player, now); }
                earnedSkill = null;
            }

            if (fireActivated) {
                /*
                 * Trả lời đúng câu FIRE_UP sẽ kích hoạt buff cho
                 * những câu tiếp theo trong đúng 15 giây.
                 * Nếu đang cháy, lần nhận mới sẽ làm mới mốc 15 giây.
                 */
                player.burningUntil =
                        now + FIRE_UP_DURATION_MS;

                addSkillEventLocked(
                        room,
                        SKILL_FIRE_UP,
                        player,
                        player,
                        0D,
                        now
                );
            }

            fillAnswerResult(
                    result,
                    player,
                    correct,
                    scoreDelta,
                    fireBoostApplied,
                    fireActivated
            );
            result.setScoreMultiplier(scoreMultiplier);
            if (MODE_LUM_NGAY.equals(room.settings.mode)) {
                result.setMessage(correct ? "CHÍNH XÁC! Bạn nhận 1 lượt bóc trứng." : "SAI RỒI! Trả lời đúng để nhận lượt bóc trứng.");
            }

            if (MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
                result.setMessage(correct
                        ? "CHÍNH XÁC! Bắn " + demonShot.bullets + " viên, trúng " + demonShot.hits + " phát, diệt " + demonShot.kills + " quỷ." +
                            " +" + demonShot.points + " điểm." + (demonShot.rescued ? " CỨU ĐỘI!" : "")
                        : "SAI RỒI! Trừ 15 streak. Streak hiện tại: " + player.streak + ".");
            }

            if (correct && scoreMultiplier > 1) {
                result.setMessage(
                        "CHÍNH XÁC! LƯỢT MAY MẮN x" + scoreMultiplier +
                        ": +" + formatScore(scoreDelta) + " điểm."
                );
            }

            if (MODE_ESCAPE_DUMB_DEMON.equals(room.settings.mode)) {
                int otherTeam = player.teamNumber == 1 ? 2 : 1;
                int dumbBallSteps = calculateDumbBallAnswerDistanceLocked(
                        room,
                        player,
                        correct,
                        fireBoostApplied
                );
                String doubleActionLabel =
                        isDoubleActionPlayerLocked(room, player)
                                ? " NGƯỜI GÁNH ĐỘI x2!"
                                : "";

                if (correct) {
                    result.setMessage(
                            "CHÍNH XÁC!" + doubleActionLabel +
                            " Đẩy QUỶ NGU sang ĐỘI " +
                            otherTeam +
                            " " + dumbBallSteps + " bước."
                    );
                } else {
                    result.setMessage(
                            "SAI RỒI!" + doubleActionLabel +
                            " QUỶ NGU bị hút về ĐỘI " +
                            player.teamNumber +
                            " " + dumbBallSteps + " bước."
                    );
                }
            }

            /*
             * COUNTDOWN không chờ người khác:
             * mỗi account nhận câu random riêng ngay sau answer.
             */
            player.currentQuestion = null;
            player.currentSkillType = null;

            if (afterMatchDeadline) {
                // Score the last timed submission without issuing another question or skill.
                player.pendingSkillType = null;
            } else if (MODE_DEMON_DEFENSE.equals(room.settings.mode) && SKILL_UNFREEZE.equals(earnedSkill)) {
                player.unfreezeCharges = Math.min(1, player.unfreezeCharges + 1);
                result.setMessage(result.getMessage() + " Nhận GIẢI BĂNG: dùng để cứu một đồng đội.");
                assignNextCountdownQuestionLocked(room, player);
            } else if (SKILL_RESET_PASSWORD.equals(earnedSkill)) {
                player.pendingSkillType = SKILL_RESET_PASSWORD;
                preparePasswordSelectionLocked(player);
            } else if (fireActivated) {
                assignNextCountdownQuestionLocked(
                        room,
                        player
                );
            } else if (
                earnedSkill != null &&
                countSkillTargetsLocked(room, player, earnedSkill) > 0
            ) {
                player.pendingSkillType = earnedSkill;
                preparePendingSkillTargetsLocked(
                        room,
                        player
                );
            } else {
                assignNextCountdownQuestionLocked(
                        room,
                        player
                );
            }

            describeFindMistakesGrade(result, question, correctedMistakes, scoreDelta);
            if (redistributedPoints > 0) {
                result.setMessage(result.getMessage() + " CHIA ĐIỂM: đã chuyển " + redistributedPoints + " điểm cho nhóm cuối.");
            }
            completeVideoAnswerLocked(room, result);
            result.setRoom(
                    snapshotLocked(
                        room,
                        username
                    )
            );
        }

        broadcastGeneric(room);

        return result;
    }


    @Override
    public BattleOnlineRoomDto useSkill(
            String roomCode,
            String username,
            BattleOnlineUseSkillDto skillDto) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        if (skillDto != null && SKILL_REDISTRIBUTE_SCORE.equals(skillDto.getSkillType())) {
            return useRedistributionEgg(room, username, skillDto);
        }
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requirePlaying(room);
            if (room.giftOpening) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Đang trong vòng bóc trứng, không thể dùng skill.");
            }
            if (!room.settings.skillsEnabled) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Host đã tắt skill trong trận này.");
            }

            if (!isCountdownLikeMode(room.settings.mode)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Skill chỉ sử dụng trong COUNTDOWN."
                );
            }

            if (System.currentTimeMillis() >= room.matchEndsAt) {
                finishMatchAfterGraceLocked(room, System.currentTimeMillis());
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hết thời gian trận."
                );
            }

            PlayerState actor = requirePlayer(room, username);

            requireActivePlayer(actor);

            advanceDemonDefenseLocked(room, System.currentTimeMillis());
            requirePlaying(room);
            requireLivingDemonPlayerLocked(room, actor);
            if ((MODE_DEMON_DEFENSE.equals(room.settings.mode) || MODE_LUM_NGAY.equals(room.settings.mode)) && actor.frozenUntil > System.currentTimeMillis()) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn đang bị đóng băng.");
            }
            if (MODE_LUM_NGAY.equals(room.settings.mode) && actor.wrongAnswerPenaltyUntil > System.currentTimeMillis()) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chờ hết thời gian khóa để dùng skill.");
            }

            boolean rescueRequest = MODE_DEMON_DEFENSE.equals(room.settings.mode) &&
                    skillDto != null && SKILL_UNFREEZE.equals(skillDto.getSkillType());
            boolean rottenEggRequest = skillDto != null && SKILL_ROTTEN_EGG_THROW.equals(skillDto.getSkillType());
            String requestedSkill = rescueRequest ? SKILL_UNFREEZE : actor.pendingSkillType;
            if (!rottenEggRequest && requestedSkill != null && !isSkillEnabledLocked(room, requestedSkill)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Skill này đã bị host tắt.");
            }
            if (rottenEggRequest) {
                useRottenEggLocked(room, actor, clean(skillDto.getTargetUsername()));
                dto = snapshotLocked(room, username);
            } else if (rescueRequest) {
                useUnfreezeLocked(room, actor, clean(skillDto.getTargetUsername()));
                dto = snapshotLocked(room, username);
            } else {

                if (SKILL_REDISTRIBUTE_SCORE.equals(actor.pendingSkillType)) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Hãy chọn người chuyển và người nhận điểm.");
                }
                if (actor.pendingSkillType == null) {
                    throw new BattleOnlineException(
                            HttpStatus.CONFLICT,
                            "Bạn không có skill đang chờ sử dụng."
                    );
                }

                ensurePendingSkillTargetsLocked(
                        room,
                        actor
                );

                String targetUsername =
                        skillDto != null
                                ? clean(skillDto.getTargetUsername())
                                : "";

                if (
                    actor.pendingSkillTargetUsernames.isEmpty() &&
                    countSkillTargetsLocked(room, actor) == 0
                ) {
                    releasePendingSkillWhenNoTargetLocked(
                            room,
                            actor
                    );
                } else {
                    if (targetUsername.length() == 0) {
                        throw new BattleOnlineException(
                                HttpStatus.BAD_REQUEST,
                                "Bạn phải chọn một mục tiêu để sử dụng skill."
                        );
                    }

                    if (
                        !actor.pendingSkillTargetUsernames.contains(
                            targetUsername
                        )
                    ) {
                        throw new BattleOnlineException(
                                HttpStatus.BAD_REQUEST,
                                "Người chơi này không nằm trong 4 mục tiêu được random."
                        );
                    }

                    PlayerState target = room.players.get(targetUsername);

                    if (!isSkillTargetEligibleLocked(
                            room,
                            actor,
                            target,
                            actor.pendingSkillType
                    )) {
                        throw new BattleOnlineException(
                                HttpStatus.BAD_REQUEST,
                                "Người chơi được chọn không hợp lệ, cùng đội hoặc đã mất kết nối."
                        );
                    }

                    String skillType = actor.pendingSkillType;
                    double amount = 0D;
                    long now = System.currentTimeMillis();

                    if (SKILL_MONEY_BEG.equals(skillType)) {
                        if (isBlank(target.currentPassword)) {
                            throw new BattleOnlineException(
                                    HttpStatus.BAD_REQUEST,
                                    "Người chơi này chưa chọn mật khẩu. Hãy chọn người khác."
                            );
                        }

                        preparePasswordGuessLocked(room, actor, target);
                        actor.pendingSkillTargetUsernames.clear();
                    } else if (SKILL_FREEZE.equals(skillType)) {
                        target.frozenUntil = now + FREEZE_DURATION_MS;
                    } else if (SKILL_INVERT.equals(skillType)) {
                        target.invertedUntil =
                                Math.max(now, target.invertedUntil) +
                                INVERT_DURATION_MS;
                    } else if (SKILL_BREAK_STREAK.equals(skillType)) {
                        /*
                         * Luôn cho phép phá, kể cả streak hiện đang bằng 0.
                         */
                        amount = MODE_DEMON_DEFENSE.equals(room.settings.mode)
                                ? Math.min(DemonDefenseGame.BREAK_STREAK_DEDUCTION, target.streak) : target.streak;
                        target.streak = MODE_DEMON_DEFENSE.equals(room.settings.mode)
                                ? DemonDefenseGame.breakStreak(target.streak) : 0;
                        if (room.demonDefense != null) { room.demonDefense.updatePlayerStreak(target.username, target.streak); }
                    } else if (SKILL_STEAL_SCORE.equals(skillType)) {
                        amount = Math.floor(
                                Math.max(0D, target.score) * 0.05D
                        );

                        target.score -= amount;
                        actor.score += amount;
                    } else {
                        throw new BattleOnlineException(
                                HttpStatus.CONFLICT,
                                "Skill không hợp lệ."
                        );
                    }

                    if (!SKILL_MONEY_BEG.equals(skillType)) {
                        addSkillEventLocked(
                                room,
                                skillType,
                                actor,
                                target,
                                amount,
                                now
                        );

                        actor.pendingSkillType = null;
                        actor.pendingSkillTargetUsernames.clear();

                        if (!MODE_LUM_NGAY.equals(room.settings.mode) || actor.currentQuestion == null) {
                            assignNextCountdownQuestionLocked(room, actor);
                        }
                    }
                }

                dto = snapshotLocked(room, username);
            }
        }

        broadcastGeneric(room);

        return dto;
    }

    @Override
    public BattleOnlineRoomDto openDemonBag(String roomCode, String username, String bagId, int choice) {
        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto result;
        synchronized (room) {
            requirePlaying(room);
            if (!MODE_DEMON_DEFENSE.equals(room.settings.mode) || room.demonDefense == null) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Phòng này không có túi mù Diệt Quỷ Ngu.");
            }
            PlayerState player = requirePlayer(room, username);
            requireActivePlayer(player);
            if (choice < 1 || choice > DemonDefenseGame.BAG_CHOICES) {
                throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Hãy chọn một trong ba túi.");
            }
            long now = System.currentTimeMillis();
            advanceDemonDefenseLocked(room, now);
            requirePlaying(room);
            requireLivingDemonPlayerLocked(room, player);
            DemonDefenseGame.BagState bag = room.demonDefense.bagForPlayer(username);
            if (bag != null && bag.lastReward != null && bag.lastReward.bagId.equals(bagId)) {
                return snapshotLocked(room, username);
            }
            DemonDefenseGame.BagReward reward = room.demonDefense.openBag(username, bagId, choice, demonGameTime(room, now), random);
            if (reward == null) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Lượt mở túi đã đổi. Hãy chọn lại túi đang có.");
            }
            player.score += reward.points;
            if (reward.rescued) { player.demonRescues++; }
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room);
        return result;
    }

    @Override
    public BattleOnlineGiftClaimResultDto claimGift(String roomCode, String username, BattleOnlineGiftClaimDto request) {
        username = requireUsername(username);
        RoomState room = requireRoom(roomCode);
        BattleOnlineGiftClaimResultDto result = new BattleOnlineGiftClaimResultDto();
        synchronized (room) {
            requirePlaying(room);
            if (!MODE_LUM_NGAY.equals(room.settings.mode) || room.giftDrop == null) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Phòng này không có box quà LỤM NGAY.");
            }
            long now = System.currentTimeMillis();
            if (room.giftOpening) {
                if (now >= room.giftOpeningEndsAt) {
                    completeMatchLocked(room);
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Đã hết thời gian bóc trứng.");
                }
            } else if (room.findMistakesQuestion != null) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chờ vòng sửa lỗi kết thúc để bóc trứng.");
            } else if (room.videoSynchronized) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chờ hết video để bắt đầu bóc trứng.");
            } else if (now >= room.matchEndsAt) {
                finishMatchAfterGraceLocked(room, now);
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Hết thời gian trận.");
            }
            PlayerState player = requirePlayer(room, username);
            requireActivePlayer(player);
            if (player.pendingSkillType != null) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Dùng skill đang có trước khi bóc trứng tiếp.");
            }
            if (player.frozenUntil > now || player.wrongAnswerPenaltyUntil > now) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn chưa thể bóc trứng lúc này.");
            }
            if (player.giftCredits <= 0) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn đã dùng hết lượt bóc trứng.");
            }
            boolean canRedistribute = isSkillEnabledLocked(room, SKILL_REDISTRIBUTE_SCORE)
                    && !redistributionChoiceLocked(room, null).donors.isEmpty();
            GiftDropGame.Gift gift = room.giftDrop.claim(username, request != null ? request.getGiftId() : null,
                    room.giftLightning != null && room.giftLightning.isActive(now), now, canRedistribute);
            if (gift == null) { throw new BattleOnlineException(HttpStatus.CONFLICT, "Trứng không còn trong pool của bạn. Chọn trứng khác nhé!"); }
            player.giftCredits--;
            player.giftCreditVersion++;
            if (findMistakesEggMinimum(player.findMistakesRank) == 0 && room.giftLightning != null
                    && (!room.giftOpening || hasOutstandingGiftCreditsLocked(room))
                    && room.giftLightning.tryCollect(now, player.username, displayName(player))) {
                gift = GiftDropGame.lightningGift(gift.id, room.lumLuckyAppearance);
            }
            if (SKILL_REDISTRIBUTE_SCORE.equals(gift.skillType)) {
                player.pendingSkillType = gift.skillType;
                player.pendingRedistributionEggId = gift.id;
            } else if (gift.skillType != null) {
                player.pendingSkillType = gift.skillType;
                preparePendingSkillTargetsLocked(room, player);
            }
            player.score = roundScoreToOneDecimal(player.score + gift.points);
            double awardedPoints = gift.rewardLevel == GiftDropGame.ROTTEN_EGG_LEVEL
                    || gift.rewardLevel == GiftDropGame.PERRY_HAT_LEVEL
                    ? gift.points : applyDoubleActionScoreLocked(room, player, gift.points);
            boolean collectionWasComplete = room.giftDrop.hasCompletedDragonBallCollection(player.username);
            room.giftDrop.recordClaim(gift, player.username, displayName(player), awardedPoints, now);
            if (!collectionWasComplete && room.giftDrop.hasCompletedDragonBallCollection(player.username)) {
                double scoreBefore = player.score;
                player.score = roundScoreToOneDecimal(scoreBefore * 3D);
                room.giftDrop.recordDragonBallCollectionScore(player.username, scoreBefore, player.score);
                player.frozenUntil = 0L;
                player.invertedUntil = 0L;
            }
            result.setSkillType(gift.skillType);
            result.setRewardImage(gift.rewardImage); result.setRewardLabel(gift.rewardLabel);
            result.setRewardLevel(gift.rewardLevel); result.setPoints(awardedPoints);
            if (room.giftOpening && !hasOutstandingGiftActionsLocked(room)) { completeMatchLocked(room); }
            result.setRoom(snapshotLocked(room, username));
        }
        broadcastGeneric(room);
        return result;
    }

    private BattleOnlineRoomDto useRedistributionEgg(RoomState room, String username, BattleOnlineUseSkillDto request) {
        BattleOnlineRoomDto result;
        synchronized (room) {
            requirePlaying(room);
            PlayerState actor = requirePlayer(room, username);
            requireActivePlayer(actor);
            if (!MODE_LUM_NGAY.equals(room.settings.mode) || !isSkillEnabledLocked(room, SKILL_REDISTRIBUTE_SCORE)
                    || !SKILL_REDISTRIBUTE_SCORE.equals(actor.pendingSkillType) || actor.pendingRedistributionEggId == null
                    || !actor.pendingRedistributionEggId.equals(request.getEggId())) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Lượt Chia điểm này không còn hiệu lực.");
            }
            long now = System.currentTimeMillis();
            if (now >= room.matchEndsAt) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Đã hết thời gian dùng Chia điểm.");
            }
            if (actor.frozenUntil > now || actor.wrongAnswerPenaltyUntil > now) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chờ hết thời gian khóa để dùng skill.");
            }

            BattleOnlineRoomDto.RedistributionChoice choice = redistributionChoiceLocked(room, actor.pendingRedistributionEggId);
            String source = clean(request.getSourceUsername());
            String target = clean(request.getTargetUsername());
            if (!(choice.donors.isEmpty() && source.isEmpty() && target.isEmpty())) {
                Integer points = choice.donors.get(source);
                if (points == null || !choice.recipients.contains(target)) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Thứ hạng đã thay đổi. Hãy chọn lại người chuyển và người nhận.");
                }
                Map<String, Double> changes = new LinkedHashMap<>();
                applyRedistributionChange(room.players.get(source), -points, changes);
                applyRedistributionChange(room.players.get(target), points, changes);
                addSkillEventLocked(room, SKILL_REDISTRIBUTE_SCORE, actor, actor, points, now).setScoreChanges(changes);
            }

            actor.pendingSkillType = null;
            actor.pendingRedistributionEggId = null;
            actor.pendingSkillTargetUsernames.clear();
            if (room.giftOpening) {
                if (!hasOutstandingGiftActionsLocked(room)) { completeMatchLocked(room); }
            } else if (actor.currentQuestion == null) {
                assignNextCountdownQuestionLocked(room, actor);
            }
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room);
        return result;
    }

    @Override
    public BattleOnlineRoomDto finishGiftOpening(String roomCode, String username) {
        username = requireUsername(username); RoomState room = requireRoom(roomCode); BattleOnlineRoomDto result;
        synchronized (room) {
            requirePlaying(room); requireHost(room, username); requireGiftOpeningLocked(room);
            completeMatchLocked(room); result = snapshotLocked(room, username);
        }
        broadcastGeneric(room); return result;
    }

    @Override
    public BattleOnlineRoomDto extendGiftOpening(String roomCode, String username) {
        username = requireUsername(username); RoomState room = requireRoom(roomCode); BattleOnlineRoomDto result;
        synchronized (room) {
            requirePlaying(room); requireHost(room, username); requireGiftOpeningLocked(room);
            long now = System.currentTimeMillis();
            room.giftOpeningEndsAt = Math.max(now, room.giftOpeningEndsAt) + 60000L;
            if (room.giftLightning != null) { room.giftLightning.extendTo(room.giftOpeningEndsAt); }
            room.matchEndsAt = room.giftOpeningEndsAt;
            scheduleMatchFinish(room, room.giftOpeningEndsAt);
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room); return result;
    }


    @Override
    public BattleOnlineRoomDto choosePassword(
            String roomCode,
            String username,
            BattleOnlinePasswordChoiceDto passwordDto) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto dto;

        synchronized (room) {
            requirePlaying(room);

            if (!MODE_MONEY_BEG.equals(room.settings.mode)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Phòng này không sử dụng mật khẩu XIN TÍ TIỀN."
                );
            }

            if (System.currentTimeMillis() >= room.matchEndsAt) {
                finishMatchAfterGraceLocked(room, System.currentTimeMillis());
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hết thời gian trận."
                );
            }

            PlayerState player = requirePlayer(room, username);
            requireActivePlayer(player);

            if (
                !player.passwordSelectionRequired ||
                player.passwordOptions.isEmpty()
            ) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Bạn không có lượt chọn mật khẩu đang chờ."
                );
            }

            String optionKey = normalizePasswordOptionKey(
                    passwordDto != null
                            ? passwordDto.getOptionKey()
                            : null
            );

            String customPassword = passwordDto != null
                    ? passwordDto.getCustomPassword()
                    : null;

            if (!isBlank(customPassword)) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Hãy chọn một trong ba mật khẩu do hệ thống tạo."
                );
            }

            String selectedPassword = player.passwordOptions.get(optionKey);

            if (selectedPassword == null) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Mật khẩu được chọn không hợp lệ."
                );
            }

            boolean resetSkill =
                    SKILL_RESET_PASSWORD.equals(player.pendingSkillType);
            if (resetSkill && !isSkillEnabledLocked(room, SKILL_RESET_PASSWORD)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Host đã tắt skill ĐẶT LẠI MẬT KHẨU.");
            }

            if (
                resetSkill &&
                selectedPassword.equals(player.currentPassword)
            ) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Mật khẩu mới phải khác mật khẩu hiện tại."
                );
            }

            player.currentPassword = selectedPassword;
            player.passwordSelectionRequired = false;
            player.passwordOptions.clear();

            if (resetSkill) {
                addSkillEventLocked(
                        room,
                        SKILL_RESET_PASSWORD,
                        player,
                        player,
                        0D,
                        System.currentTimeMillis()
                );

                player.pendingSkillType = null;
                player.pendingSkillTargetUsernames.clear();
            }

            assignNextCountdownQuestionLocked(room, player);
            dto = snapshotLocked(room, username);
        }

        broadcastGeneric(room);
        return dto;
    }


    @Override
    public BattleOnlinePasswordGuessResultDto guessPassword(
            String roomCode,
            String username,
            BattleOnlinePasswordGuessDto passwordDto) {

        username = requireUsername(username);

        RoomState room = requireRoom(roomCode);
        BattleOnlinePasswordGuessResultDto result =
                new BattleOnlinePasswordGuessResultDto();

        synchronized (room) {
            requirePlaying(room);
            if (!isSkillEnabledLocked(room, SKILL_MONEY_BEG)) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Host đã tắt skill XIN TÍ TIỀN.");
            }

            if (!MODE_MONEY_BEG.equals(room.settings.mode)) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Phòng này không có skill XIN TÍ TIỀN."
                );
            }

            if (System.currentTimeMillis() >= room.matchEndsAt) {
                finishMatchAfterGraceLocked(room, System.currentTimeMillis());
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Hết thời gian trận."
                );
            }

            PlayerState actor = requirePlayer(room, username);
            requireActivePlayer(actor);
            if (expirePasswordGuessLocked(room, actor, System.currentTimeMillis())) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Hết 10 giây chọn mật khẩu. Bạn đã mất lượt hack.");
            }
            if (passwordDto != null && passwordDto.getPasswordGuessEndsAt() > 0L &&
                    passwordDto.getPasswordGuessEndsAt() != actor.passwordGuessEndsAt) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Lượt hack này không còn hiệu lực.");
            }

            if (
                !SKILL_MONEY_BEG.equals(actor.pendingSkillType) ||
                actor.pendingPasswordGuessTargetUsername == null ||
                actor.passwordGuessOptions.isEmpty()
            ) {
                throw new BattleOnlineException(
                        HttpStatus.CONFLICT,
                        "Bạn không có lượt đoán mật khẩu đang chờ."
                );
            }

            String optionKey = normalizePasswordOptionKey(
                    passwordDto != null
                            ? passwordDto.getOptionKey()
                            : null
            );

            if (!actor.passwordGuessOptions.containsKey(optionKey)) {
                throw new BattleOnlineException(
                        HttpStatus.BAD_REQUEST,
                        "Mật khẩu dự đoán không hợp lệ."
                );
            }

            PlayerState target = room.players.get(
                    actor.pendingPasswordGuessTargetUsername
            );

            boolean correct = optionKey.equals(
                    actor.pendingPasswordGuessCorrectKey
            );

            double amount = 0D;

            if (correct && target != null && target != actor) {
                amount = roundScoreToOneDecimal(
                        Math.max(0D, target.score) * MONEY_BEG_STEAL_RATE
                );

                target.score = roundScoreToOneDecimal(
                        Math.max(0D, target.score - amount)
                );

                actor.score = roundScoreToOneDecimal(actor.score + amount);
            }

            addPasswordGuessEventLocked(
                    room,
                    actor,
                    target,
                    correct,
                    amount,
                    System.currentTimeMillis()
            );

            actor.pendingSkillType = null;
            actor.pendingSkillTargetUsernames.clear();
            actor.pendingPasswordGuessTargetUsername = null;
            actor.pendingPasswordGuessCorrectKey = null;
            actor.passwordGuessOptions.clear();
            actor.passwordGuessEndsAt = 0L;

            assignNextCountdownQuestionLocked(room, actor);
            result.setCorrect(correct);
            result.setAmount(amount);
            result.setMessage(
                    correct
                            ? "CORRECT! Bạn đã lấy được " +
                                formatScore(amount) + " điểm."
                            : "INCORRECT! Bạn không lấy được điểm."
            );
            result.setRoom(snapshotLocked(room, username));
        }

        broadcastGeneric(room);
        return result;
    }


    private void preparePasswordSelectionLocked(PlayerState player) {
        player.passwordOptions.clear();

        Set<String> disallowed = new LinkedHashSet<String>();

        if (!isBlank(player.currentPassword)) {
            disallowed.add(player.currentPassword);
        }

        List<String> values = generateTieredPasswords(disallowed);

        for (int index = 0; index < PASSWORD_OPTION_KEYS.length; index++) {
            player.passwordOptions.put(
                    PASSWORD_OPTION_KEYS[index],
                    values.get(index)
            );
        }

        player.passwordSelectionRequired = true;
        player.currentQuestion = null;
        player.currentSkillType = null;
    }


    private void preparePasswordGuessLocked(
            RoomState room,
            PlayerState actor,
            PlayerState target) {

        actor.passwordGuessOptions.clear();

        List<List<String>> passwordGroups =
                generatePasswordGuessGroups(target.currentPassword);

        Collections.shuffle(passwordGroups, random);

        List<String> groupedValues = new ArrayList<String>();

        for (List<String> passwordGroup : passwordGroups) {
            Collections.shuffle(passwordGroup, random);
            groupedValues.addAll(passwordGroup);
        }

        for (
            int index = 0;
            index < PASSWORD_GUESS_OPTION_KEYS.length;
            index++
        ) {
            String key = PASSWORD_GUESS_OPTION_KEYS[index];
            String value = groupedValues.get(index);

            actor.passwordGuessOptions.put(key, value);

            if (target.currentPassword.equals(value)) {
                actor.pendingPasswordGuessCorrectKey = key;
            }
        }

        actor.pendingPasswordGuessTargetUsername = target.username;
        actor.currentQuestion = null;
        actor.currentSkillType = null;
        actor.passwordGuessEndsAt = System.currentTimeMillis() + PASSWORD_GUESS_DURATION_MS;
        schedulePasswordGuessTimeout(room, actor, actor.passwordGuessEndsAt);
    }

    private void schedulePasswordGuessTimeout(final RoomState room, final PlayerState actor, final long expectedEndsAt) {
        if (room.adminTerminated || !PLAYING.equals(room.status)) { return; }
        ScheduledFuture<?> previous = room.passwordGuessTimers.remove(actor.username);
        if (previous != null) { previous.cancel(false); }
        ScheduledFuture<?> future = scheduler.schedule(new Runnable() {
            @Override public void run() { expirePasswordGuess(room, actor, expectedEndsAt); }
        }, Math.max(0L, expectedEndsAt - System.currentTimeMillis()), TimeUnit.MILLISECONDS);
        room.passwordGuessTimers.put(actor.username, future);
    }

    private void expirePasswordGuess(RoomState room, PlayerState actor, long expectedEndsAt) {
        boolean changed;
        synchronized (room) {
            // A timer from a completed attempt or a removed room must never consume another hack.
            if (rooms.get(room.code) != room || room.players.get(actor.username) != actor ||
                    actor.passwordGuessEndsAt != expectedEndsAt || !PLAYING.equals(room.status)) { return; }
            room.passwordGuessTimers.remove(actor.username);
            if (System.currentTimeMillis() < expectedEndsAt) {
                schedulePasswordGuessTimeout(room, actor, expectedEndsAt); return;
            }
            changed = expirePasswordGuessLocked(room, actor, System.currentTimeMillis());
        }
        if (changed) { broadcastGeneric(room); }
    }

    private void cancelPasswordGuessTimersLocked(RoomState room) {
        for (ScheduledFuture<?> timer : room.passwordGuessTimers.values()) { timer.cancel(false); }
        room.passwordGuessTimers.clear();
    }

    private boolean expirePasswordGuessLocked(RoomState room, PlayerState actor, long now) {
        if (!PLAYING.equals(room.status) || !MODE_MONEY_BEG.equals(room.settings.mode) ||
                !SKILL_MONEY_BEG.equals(actor.pendingSkillType) || actor.pendingPasswordGuessTargetUsername == null ||
                actor.passwordGuessEndsAt <= 0L || now < actor.passwordGuessEndsAt) { return false; }
        actor.pendingSkillType = null;
        actor.pendingSkillTargetUsernames.clear();
        actor.pendingPasswordGuessTargetUsername = null;
        actor.pendingPasswordGuessCorrectKey = null;
        actor.passwordGuessOptions.clear();
        actor.passwordGuessEndsAt = 0L;
        assignNextCountdownQuestionLocked(room, actor);
        return true;
    }


    /* Ba lựa chọn được chia thành ba nhóm, mỗi nhóm đúng một mật khẩu. */
    private List<List<String>> generatePasswordGuessGroups(
            String realPassword) {

        List<List<String>> groups =
                new ArrayList<List<String>>();

        Set<String> used = new LinkedHashSet<String>();
        used.add(realPassword);

        addPasswordGuessGroup(groups, realPassword);

        int realTier = passwordDifficultyTier(realPassword);

        for (int offset = 1; offset <= 2; offset++) {
            int tier = (realTier + offset) % 3;
            String base = generateDistinctPasswordForTier(tier, used);

            used.add(base);
            addPasswordGuessGroup(groups, base);
        }

        return groups;
    }


    private void addPasswordGuessGroup(
            List<List<String>> groups,
            String base) {

        List<String> group = new ArrayList<String>();
        group.add(base);
        groups.add(group);
    }


    private String generateDistinctPasswordForTier(
            int tier,
            Set<String> disallowed) {

        for (int attempt = 0; attempt < 200; attempt++) {
            String candidate = generatePassword(tier);

            if (!disallowed.contains(candidate)) {
                return candidate;
            }
        }

        return generateUniquePasswords(1, disallowed).get(0);
    }


    private String generatePasswordPairMate(
            String base,
            Set<String> disallowed) {

        for (int attempt = 0; attempt < 200; attempt++) {
            String candidate = mutatePasswordWithoutAccentLeak(base);

            if (
                !base.equals(candidate) &&
                !disallowed.contains(candidate)
            ) {
                return candidate;
            }
        }

        Set<String> blocked = new LinkedHashSet<String>(disallowed);
        blocked.add(base);
        return generateUniquePasswords(1, blocked).get(0);
    }


    private int passwordDifficultyTier(String password) {
        int[] shape = passwordShape(password);
        int digits = shape[1];

        if (digits >= 2) {
            return 2;
        }

        if (digits == 1) {
            return 1;
        }

        return 0;
    }


    private List<String> generateTieredPasswords(Set<String> disallowed) {
        Set<String> result = new LinkedHashSet<String>();

        for (int difficulty = 0; difficulty < 3; difficulty++) {
            int attempts = 0;

            while (attempts < 100) {
                attempts += 1;
                String password = generatePassword(difficulty);

                if (
                    !result.contains(password) &&
                    (disallowed == null || !disallowed.contains(password))
                ) {
                    result.add(password);
                    break;
                }
            }
        }

        while (result.size() < 3) {
            String fallback = generatePassword(random.nextInt(3));

            if (
                !result.contains(fallback) &&
                (disallowed == null || !disallowed.contains(fallback))
            ) {
                result.add(fallback);
            }
        }

        List<String> values = new ArrayList<String>(result);
        Collections.shuffle(values, random);
        return values;
    }


    private List<String> generateUniquePasswords(
            int count,
            Set<String> disallowed) {

        Set<String> result = new LinkedHashSet<String>();
        int attempts = 0;

        while (result.size() < count && attempts < 200) {
            attempts += 1;
            String password = generatePassword(random.nextInt(3));

            if (disallowed == null || !disallowed.contains(password)) {
                result.add(password);
            }
        }

        while (result.size() < count) {
            char suffix = (char) ('a' + random.nextInt(26));
            String fallback = "mat khau du phong " + suffix;

            if (disallowed == null || !disallowed.contains(fallback)) {
                result.add(fallback);
            }
        }

        return new ArrayList<String>(result);
    }


    /*
     * Hai phương án sai đều là mật khẩu đã làm rối hoàn chỉnh, sau đó được
     * xếp theo độ giống mật khẩu thật về cấu trúc.
     */
    private List<String> generateSimilarPasswordDecoys(
            String realPassword,
            int count) {

        Set<String> result = new LinkedHashSet<String>();

        /* Ưu tiên tạo mồi cùng khuôn bằng cách đổi đúng một ký tự. */
        int shapeAttempts = 0;

        while (result.size() < count && shapeAttempts < 100) {
            shapeAttempts += 1;

            String candidate = mutatePasswordWithoutAccentLeak(realPassword);

            if (!realPassword.equals(candidate)) {
                result.add(candidate);
            }
        }

        Set<String> candidateSet = new LinkedHashSet<String>();
        int attempts = 0;

        while (candidateSet.size() < 120 && attempts < 500) {
            attempts += 1;

            String candidate = generatePassword(random.nextInt(3));

            if (!realPassword.equals(candidate)) {
                candidateSet.add(candidate);
            }
        }

        final String passwordToMatch = realPassword;
        List<String> candidates =
                new ArrayList<String>(candidateSet);

        /* Xáo trước để các trường hợp cùng điểm không bị thiên vị cụm đầu. */
        Collections.shuffle(candidates, random);
        Collections.sort(
                candidates,
                new Comparator<String>() {
                    @Override
                    public int compare(String left, String right) {
                        return Integer.compare(
                                passwordShapeDistance(passwordToMatch, left),
                                passwordShapeDistance(passwordToMatch, right)
                        );
                    }
                }
        );

        for (String candidate : candidates) {
            if (result.size() >= count) {
                break;
            }

            result.add(candidate);
        }

        if (result.size() < count) {
            Set<String> disallowed = new LinkedHashSet<String>(result);
            disallowed.add(realPassword);

            List<String> fallback = generateUniquePasswords(
                    count - result.size(),
                    disallowed
            );

            result.addAll(fallback);
        }

        return new ArrayList<String>(result);
    }


    private String mutatePasswordWithoutAccentLeak(String password) {
        int[] codePoints = password.codePoints().toArray();
        List<Integer> mutablePositions = new ArrayList<Integer>();

        for (int index = 0; index < codePoints.length; index++) {
            if (!Character.isWhitespace(codePoints[index])) {
                mutablePositions.add(index);
            }
        }

        if (mutablePositions.isEmpty()) {
            return password;
        }

        int position = mutablePositions.get(
                random.nextInt(mutablePositions.size())
        );

        int original = codePoints[position];
        int replacement = randomSameClassPasswordCodePoint(original);

        if (isPasswordWordSeparator(original)) {
            for (int index = 0; index < codePoints.length; index++) {
                if (codePoints[index] == original) {
                    codePoints[index] = replacement;
                }
            }
        } else {
            codePoints[position] = replacement;
        }

        return new String(codePoints, 0, codePoints.length);
    }


    private int randomSameClassPasswordCodePoint(int original) {
        if (Character.isDigit(original)) {
            int replacement;

            do {
                replacement = '0' + random.nextInt(10);
            } while (replacement == original);

            return replacement;
        }

        if (Character.isLetter(original)) {
            boolean upperCase = Character.isUpperCase(original);
            int replacement;

            do {
                replacement =
                        (upperCase ? 'A' : 'a') + random.nextInt(26);
            } while (replacement == original);

            return replacement;
        }

        int characterClass = passwordCharacterClass(original);

        if (characterClass == 3) {
            int replacement;

            if (isPasswordWordSeparator(original)) {
                do {
                    replacement = PASSWORD_WORD_SEPARATORS.charAt(
                            random.nextInt(PASSWORD_WORD_SEPARATORS.length())
                    );
                } while (replacement == original);

                return replacement;
            }

            do {
                replacement = PASSWORD_PUNCTUATION.charAt(
                        random.nextInt(PASSWORD_PUNCTUATION.length())
                );
            } while (replacement == original);

            return replacement;
        }

        int replacement;

        do {
            String icon = PASSWORD_ICONS[
                    random.nextInt(PASSWORD_ICONS.length)
            ];
            replacement = icon.codePointAt(0);
        } while (replacement == original);

        return replacement;
    }


    private boolean isPasswordWordSeparator(int codePoint) {
        return PASSWORD_WORD_SEPARATORS.indexOf(codePoint) >= 0;
    }


    private int passwordShapeDistance(String expected, String candidate) {
        int[] left = passwordShape(expected);
        int[] right = passwordShape(candidate);
        int score = 0;

        /* Độ dài gần nhau là quan trọng nhất, nhưng không phải dấu hiệu duy nhất. */
        score += Math.abs(left[0] - right[0]) * 3;
        score += Math.abs(left[1] - right[1]) * 5;
        score += Math.abs(left[2] - right[2]) * 3;
        score += Math.abs(left[3] - right[3]) * 5;
        score += Math.abs(left[4] - right[4]) * 7;
        score += Math.abs(left[5] - right[5]) * 2;

        /* Giữ cùng khuôn ASCII/ký tự đặc biệt để không lộ phương án thật. */
        if ((left[6] > 0) != (right[6] > 0)) {
            score += 30;
        }

        if (left[7] != right[7]) {
            score += 12;
        }

        if (left[8] != right[8]) {
            score += 12;
        }

        return score;
    }


    /*
     * [0] length, [1] digit, [2] whitespace, [3] punctuation,
     * [4] symbol/emoji, [5] uppercase, [6] non-ASCII letter,
     * [7] first character class, [8] last character class.
     */
    private int[] passwordShape(String password) {
        int[] shape = new int[9];
        int[] codePoints = password.codePoints().toArray();

        shape[0] = codePoints.length;

        for (int codePoint : codePoints) {
            int characterClass = passwordCharacterClass(codePoint);

            if (characterClass == 1) {
                shape[1] += 1;
            } else if (characterClass == 2) {
                shape[2] += 1;
            } else if (characterClass == 3) {
                shape[3] += 1;
            } else if (characterClass == 4) {
                shape[4] += 1;
            }

            if (Character.isUpperCase(codePoint)) {
                shape[5] += 1;
            }

            if (Character.isLetter(codePoint) && codePoint > 127) {
                shape[6] += 1;
            }
        }

        if (codePoints.length > 0) {
            shape[7] = passwordCharacterClass(codePoints[0]);
            shape[8] = passwordCharacterClass(
                    codePoints[codePoints.length - 1]
            );
        }

        return shape;
    }


    private int passwordCharacterClass(int codePoint) {
        if (Character.isDigit(codePoint)) {
            return 1;
        }

        if (Character.isWhitespace(codePoint)) {
            return 2;
        }

        int type = Character.getType(codePoint);

        if (
            type == Character.CONNECTOR_PUNCTUATION ||
            type == Character.DASH_PUNCTUATION ||
            type == Character.START_PUNCTUATION ||
            type == Character.END_PUNCTUATION ||
            type == Character.INITIAL_QUOTE_PUNCTUATION ||
            type == Character.FINAL_QUOTE_PUNCTUATION ||
            type == Character.OTHER_PUNCTUATION
        ) {
            return 3;
        }

        if (Character.isLetter(codePoint)) {
            return 0;
        }

        return 4;
    }


    private String generatePassword(int difficulty) {
        String phrase = PASSWORD_PHRASES[
                random.nextInt(PASSWORD_PHRASES.length)
        ];
        return limitPasswordLength(
                safe(phrase)
                        .toLowerCase(Locale.ENGLISH)
                        .trim()
                        .replaceAll("[^a-z ]", "")
                        .replaceAll("\\s+", " ")
        );
    }


    private String obfuscateEveryPasswordWord(String phrase) {
        String[] words = safe(phrase)
                .toLowerCase(Locale.ENGLISH)
                .trim()
                .split("\\s+");
        StringBuilder result = new StringBuilder();

        for (String word : words) {
            if (word.length() == 0) {
                continue;
            }

            if (result.length() > 0) {
                result.append(' ');
            }

            int insertionIndex = word.length() == 1
                    ? 1
                    : 1 + random.nextInt(word.length() - 1);

            result.append(word.substring(0, insertionIndex));
            result.append(
                    PASSWORD_INFIX_PUNCTUATION.charAt(
                            random.nextInt(PASSWORD_INFIX_PUNCTUATION.length())
                    )
            );
            result.append(word.substring(insertionIndex));
        }

        return result.toString();
    }


    private String limitPasswordLength(String value) {
        int codePointLength = value.codePointCount(0, value.length());

        if (codePointLength <= 20) {
            return value;
        }

        return value.substring(0, value.offsetByCodePoints(0, 20));
    }


    private String normalizePasswordOptionKey(String value) {
        String key = safe(value)
                .toUpperCase(Locale.ENGLISH)
                .trim();

        if (
            key.length() != 1 ||
            key.charAt(0) < 'A' ||
            key.charAt(0) > 'C'
        ) {
            return "";
        }

        return key;
    }


    private void validateAnswerDto(
            BattleOnlineAnswerDto answerDto,
            QuestionState question,
            long expectedSequence) {

        if (
            answerDto == null ||
            answerDto.getQuestionId() == null ||
            !answerDto
                .getQuestionId()
                .equals(question.id)
        ) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "Câu hỏi không còn hợp lệ."
            );
        }

        if (
            answerDto.getQuestionSequence() !=
            expectedSequence
        ) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "Đây là request của câu hỏi cũ."
            );
        }

        if (
            question.exercise == null && normalizeAnswerKey(
                answerDto.getAnswerKey()
            ) == null
        ) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Đáp án không hợp lệ."
            );
        }
    }


    private void applyWrongAnswerPenaltyLocked(
            RoomState room,
            PlayerState player,
            QuestionState question,
            String selectedKey,
            long now) {

        if (room.videoSynchronized) { return; }

        int seconds = normalizeWrongAnswerFreezeSeconds(
                room.settings.wrongAnswerFreezeSeconds
        );

        player.wrongAnswerPenaltyUntil =
                now + (seconds * 1000L);
        player.wrongAnswerQuestion = question.question;
        player.wrongAnswerCorrectAnswer =
                findAnswerText(question, question.correctKey);
        player.wrongAnswerSelectedAnswer =
                question.exercise == null ? findAnswerText(question, selectedKey) : selectedKey;
    }


    private void clearExpiredWrongAnswerPenaltyLocked(
            PlayerState player,
            long now) {

        if (
            player.wrongAnswerPenaltyUntil <= 0L ||
            now < player.wrongAnswerPenaltyUntil
        ) {
            return;
        }

        player.wrongAnswerPenaltyUntil = 0L;
        player.wrongAnswerQuestion = null;
        player.wrongAnswerCorrectAnswer = null;
        player.wrongAnswerSelectedAnswer = null;
    }


    private String findAnswerText(
            QuestionState question,
            String answerKey) {

        if (question != null && question.exercise != null) { return question.exercise.correctSummary(); }
        String normalizedKey = normalizeAnswerKey(answerKey);

        if (question == null || normalizedKey == null) {
            return "";
        }

        for (OptionState option : question.options) {
            if (normalizedKey.equals(option.key)) {
                return safe(option.text);
            }
        }

        return "";
    }


    private boolean recordWrongWordLocked(
            PlayerState player,
            QuestionState question,
            String selectedAnswer) {

        if (player == null || question == null || question.id == null) {
            return false;
        }

        WrongWordState wrong = player.wrongWords.get(question.id);
        boolean added = wrong == null;
        if (wrong == null) {
            wrong = new WrongWordState();
            wrong.questionId = question.id;
            player.wrongWords.put(question.id, wrong);
        }

        boolean guessWord = question.exercise == null && !isBlank(question.correctText) && question.options.isEmpty();
        wrong.word = guessWord ? clean(question.correctText) : clean(question.question);
        wrong.meaning = guessWord
                ? clean(question.meaning)
                : clean(findAnswerText(question, question.correctKey));
        wrong.selectedAnswer = clean(selectedAnswer);
        return added;
    }


    private void recordUnansweredClassicPlayersLocked(RoomState room) {
        if (room == null || room.classicQuestionIndex < 0) { return; }
        QuestionState question = currentClassicQuestionLocked(room);
        if (question == null) { return; }

        for (PlayerState player : room.players.values()) {
            if (player.spectator || player.answeredClassicIndex == room.classicQuestionIndex) {
                continue;
            }
            if (recordWrongWordLocked(player, question, "Không trả lời")) {
                player.wrongCount += 1;
            }
        }
    }


    private double applyScore(
            PlayerState player,
            boolean correct,
            boolean quizBattle2Scoring,
            long scoreAt) {

        double scoreDelta = 0D;

        if (correct) {
            player.streak += 1;
            player.correctCount += 1;

            if (
                quizBattle2Scoring &&
                player.streak >= 5
            ) {
                scoreDelta =
                        Math.floor(player.streak / 3D);
            } else {
                scoreDelta = 1D;
            }

            if (
                quizBattle2Scoring &&
                scoreAt < player.burningUntil
            ) {
                /*
                 * CHÁY LÊN nhân trực tiếp số điểm vừa tính của câu hiện tại
                 * (bao gồm điểm theo streak), không cộng một lượng điểm cố
                 * định. Làm tròn 1 chữ số để tránh sai số double kiểu 3.5999.
                 */
                scoreDelta = roundScoreToOneDecimal(
                        scoreDelta * FIRE_UP_SCORE_MULTIPLIER
                );
            }

            player.score += scoreDelta;
        } else {
            player.streak = 0;
            player.wrongCount += 1;

            if (quizBattle2Scoring) {
                scoreDelta = -0.5D;
                player.score += scoreDelta;
            }
        }

        return scoreDelta;
    }


    private double applyClassicSpeedScore(
            PlayerState player,
            int correctOrder) {

        player.streak += 1;
        player.correctCount += 1;

        double scoreDelta;

        if (correctOrder == 1) {
            scoreDelta = 3D;
        } else if (correctOrder == 2) {
            scoreDelta = 2D;
        } else {
            scoreDelta = 1D;
        }

        player.score += scoreDelta;

        return scoreDelta;
    }


    private void fillAnswerResult(
            BattleOnlineAnswerResultDto result,
            PlayerState player,
            boolean correct,
            double scoreDelta,
            boolean fireBoostApplied,
            boolean fireActivated) {

        result.setAccepted(true);
        result.setCorrect(correct);
        result.setScore(player.score);
        result.setStreak(player.streak);
        if (!correct) {
            result.setMessage("SAI RỒI!");
        } else if (fireActivated) {
            result.setMessage(
                    "CHÍNH XÁC! CHÁY LÊN đã bật trong 15 giây."
            );
        } else if (fireBoostApplied) {
            result.setMessage(
                    "CHÍNH XÁC! CHÁY LÊN x1.2: +" +
                    formatScore(scoreDelta) + " điểm."
            );
        } else {
            result.setMessage("CHÍNH XÁC!");
        }
    }


    /* =========================================================
       CLASSIC TIMER
       ========================================================= */

    @Override
    public BattleOnlineRoomDto videoEvent(String roomCode, String username,
            com.globits.richy.dto.BattleOnlineVideoDto event) {
        RoomState room = requireRoom(roomCode);
        BattleOnlineRoomDto result;
        boolean changed = false;
        synchronized (room) {
            requireHost(room, requireUsername(username));
            requirePlaying(room);
            com.globits.richy.dto.BattleOnlineExerciseDto content = videoContent(currentClassicQuestionLocked(room));
            if (!room.videoSynchronized || content == null || event == null ||
                    event.questionSequence != room.classicQuestionIndex + 1L ||
                    Double.isNaN(event.seconds) || Double.isInfinite(event.seconds) || event.seconds < 0 || event.seconds > 359999) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Video không còn khớp với câu hiện tại.");
            }
            if ("REOPEN".equals(event.event)) {
                long target = event.targetQuestionSequence - 1L;
                if (target < 0L || target >= room.classicQuestions.size() || !content.videoSourceId.equals(event.videoSourceId)) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Câu hỏi không thuộc video đang xem.");
                }
                com.globits.richy.dto.BattleOnlineExerciseDto selected = videoContent(room.classicQuestions.get((int) target));
                if (selected == null || !content.videoSourceId.equals(selected.videoSourceId)) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Câu hỏi không thuộc video đang xem.");
                }
                cancelClassicTimer(room.code);
                room.classicQuestionIndex = (int) target;
                room.videoQuestionRound++;
                room.videoReview = null;
                for (PlayerState player : room.players.values()) { player.currentQuestion = null; }
                startClassicQuestionLocked(room);
                room.videoPositionSeconds = selected.videoTimeSeconds;
                openVideoAnswerWindowLocked(room, selected.videoAnswerSeconds);
                changed = true;
            } else if ("CUE".equals(event.event)) {
                if ("WATCHING".equals(room.videoPhase)) {
                    if (event.seconds + 0.25D < content.videoTimeSeconds) {
                        throw new BattleOnlineException(HttpStatus.CONFLICT, "Video chưa đến mốc câu hỏi.");
                    }
                    room.videoPositionSeconds = content.videoTimeSeconds;
                    openVideoAnswerWindowLocked(room, content.videoAnswerSeconds);
                    changed = true;
                } else if (!"ANSWERING".equals(room.videoPhase)) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Câu hỏi video đã kết thúc.");
                }
            } else if ("ENDED".equals(event.event)) {
                if (!"CONTINUING".equals(room.videoPhase)) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Video vẫn còn câu hỏi cần trả lời.");
                }
                moveToNextVideoQuestionLocked(room);
                changed = true;
            } else if ("PROGRESS".equals(event.event)) {
                if (!"ANSWERING".equals(room.videoPhase)) { room.videoPositionSeconds = event.seconds; }
            } else {
                throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Thao tác video không hợp lệ.");
            }
            result = snapshotLocked(room, username);
        }
        if (changed) { broadcastGeneric(room); }
        return result;
    }

    @Override
    public BattleOnlineRoomDto controlQuestionTimer(String roomCode, String username,
            com.globits.richy.dto.BattleOnlineTimerControlDto request) {
        username = requireUsername(username); RoomState room = requireRoom(roomCode); BattleOnlineRoomDto result;
        synchronized (room) {
            requirePlaying(room); requireHost(room, username);
            if (!room.videoSynchronized || !"ANSWERING".equals(room.videoPhase) || room.classicAnswerRevealed) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chỉ tạm dừng được khi câu hỏi video đang mở.");
            }
            boolean pause = request != null && request.isPaused();
            long now = System.currentTimeMillis();
            if (pause && !room.questionTimerPaused) {
                if (now >= room.questionEndsAt) {
                    throw new BattleOnlineException(HttpStatus.CONFLICT, "Câu hỏi đã hết giờ.");
                }
                room.questionTimerRemainingMillis = Math.max(0L, room.questionEndsAt - now);
                room.questionTimerPaused = true; room.questionEndsAt = 0L;
                cancelClassicTimer(room.code); room.videoRevision++;
            } else if (!pause && room.questionTimerPaused) {
                room.questionTimerPaused = false;
                room.questionEndsAt = now + Math.max(0L, room.questionTimerRemainingMillis);
                room.questionTimerRemainingMillis = 0L; room.videoRevision++;
                long grace = classicTimeoutGraceLocked(room) + 80L;
                scheduleClassicAdvance(room.code, room.classicQuestionIndex,
                        Math.max(20L, room.questionEndsAt - now + grace));
            }
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room); return result;
    }

    @Override
    public List<com.globits.richy.dto.BattleOnlineVideoQuestionPreviewDto> getVideoQuestions(String roomCode, String username) {
        RoomState room = requireRoom(roomCode);
        synchronized (room) {
            requireHost(room, requireUsername(username));
            requirePlaying(room);
            com.globits.richy.dto.BattleOnlineExerciseDto current = videoContent(currentClassicQuestionLocked(room));
            List<com.globits.richy.dto.BattleOnlineVideoQuestionPreviewDto> result = new ArrayList<com.globits.richy.dto.BattleOnlineVideoQuestionPreviewDto>();
            if (current == null) { return result; }
            for (int i = 0; i < room.classicQuestions.size(); i++) {
                QuestionState question = room.classicQuestions.get(i);
                com.globits.richy.dto.BattleOnlineExerciseDto content = videoContent(question);
                if (content == null || !current.videoSourceId.equals(content.videoSourceId)) { continue; }
                String text = content.type == 11 || content.type == 13 ? content.contentHtml
                        : content.items.isEmpty() ? question.question : content.items.get(0).promptHtml;
                if (isBlank(text)) { text = question.question; }
                text = org.springframework.web.util.HtmlUtils.htmlUnescape(clean(text).replaceAll("<[^>]*>", " "))
                        .replaceAll("(?i)\\}\\{\\s*(?:SPACE|SENTENCE|HEADING|ENTER)\\s*\\}\\{", " ___ ")
                        .replace('\u00a0', ' ').replaceAll("\\s+", " ").trim();
                if (text.codePointCount(0, text.length()) > 56) { text = text.substring(0, text.offsetByCodePoints(0, 56)) + "…"; }
                com.globits.richy.dto.BattleOnlineVideoQuestionPreviewDto preview = new com.globits.richy.dto.BattleOnlineVideoQuestionPreviewDto();
                preview.sequence = i + 1L; preview.seconds = content.videoTimeSeconds == null ? 0 : content.videoTimeSeconds; preview.preview = text;
                result.add(preview);
            }
            return result;
        }
    }

    private boolean exerciseSupportsAutoSubmit(QuestionState question) {
        return question != null && question.exercise != null && !"SINGLE".equals(question.exercise.content.answerMode);
    }

    private boolean isTimelyAutoSubmission(BattleOnlineAnswerDto answer, QuestionState question, long now, long deadline) {
        return answer != null && answer.isAutoSubmitted() && exerciseSupportsAutoSubmit(question) &&
                now - deadline <= AUTO_SUBMIT_GRACE_MS;
    }

    private long classicTimeoutGraceLocked(RoomState room) {
        return MODE_GUESS_WORD.equals(room.settings.mode) || exerciseSupportsAutoSubmit(currentClassicQuestionLocked(room))
                ? AUTO_SUBMIT_GRACE_MS : 0L;
    }

    private void requireVideoAnswerWindowLocked(RoomState room, BattleOnlineAnswerDto answer) {
        long grace = answer != null && answer.isAutoSubmitted() ? classicTimeoutGraceLocked(room) : 0L;
        if (room.classicAnswerRevealed || !"ANSWERING".equals(room.videoPhase) || (!room.questionTimerPaused && System.currentTimeMillis() > room.questionEndsAt + grace) ||
                answer == null || answer.getQuestionSequence() != room.classicQuestionIndex + 1L ||
                answer.getVideoQuestionRound() != room.videoQuestionRound) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Câu hỏi video chưa mở hoặc đã hết giờ.");
        }
    }

    private void openVideoAnswerWindowLocked(RoomState room, int seconds) {
        room.classicAnswerRevealed = false;
        room.currentClassicAnswers.clear();
        setVideoDemonPausedLocked(room, false);
        room.videoPhase = "ANSWERING";
        room.videoRevision++;
        room.questionTimerPaused = false;
        room.questionTimerRemainingMillis = 0L;
        room.questionEndsAt = System.currentTimeMillis() + seconds * 1000L;
        long grace = classicTimeoutGraceLocked(room) + 80L;
        scheduleClassicAdvance(room.code, room.classicQuestionIndex, seconds * 1000L + grace);
    }

    private void moveToNextVideoQuestionLocked(RoomState room) {
        int next = room.classicQuestionIndex + 1;
        if (next >= room.classicQuestions.size()) {
            room.videoPhase = null;
            room.videoRevision++;
            finishMatchLocked(room);
        } else {
            room.classicQuestionIndex = next;
            startClassicQuestionLocked(room);
        }
    }

    private void completeVideoAnswerLocked(RoomState room, BattleOnlineAnswerResultDto result) {
        if (!room.videoSynchronized) { return; }
        if (!result.isCorrect() && result.getFindMistakesTotal() == null) { result.setMessage("SAI RỒI!"); }
        completeQuestionIfAllAnsweredLocked(room);
    }

    private boolean completeQuestionIfAllAnsweredLocked(RoomState room) {
        if (room.classicAnswerRevealed || (room.videoSynchronized ? !"ANSWERING".equals(room.videoPhase)
                : !MODE_CLASSIC.equals(room.settings.mode)) || !allConnectedClassicAnsweredLocked(room)) { return false; }
        if (room.videoSynchronized) {
            finishVideoAnswerWindowLocked(room);
        } else if (room.classicAutoAdvance) {
            scheduleClassicAdvance(room.code, room.classicQuestionIndex, 250L);
        } else {
            revealClassicAnswerLocked(room);
        }
        return true;
    }

    private void finishVideoAnswerWindowLocked(RoomState room) {
        finishVideoAnswerWindowLocked(room, false);
    }

    private void finishVideoAnswerWindowLocked(RoomState room, boolean hostNext) {
        if (!"ANSWERING".equals(room.videoPhase)) { return; }
        if (!hostNext && (room.classicAnswerRevealed || ((room.questionTimerPaused || System.currentTimeMillis() < room.questionEndsAt + classicTimeoutGraceLocked(room))
                && !allConnectedClassicAnsweredLocked(room)))) { return; }
        if (!hostNext && !room.classicAutoAdvance) {
            revealClassicAnswerLocked(room);
            return;
        }
        room.classicAnswerRevealed = false;
        cancelClassicTimer(room.code);
        room.questionTimerPaused = false;
        room.questionTimerRemainingMillis = 0L;
        recordUnansweredClassicPlayersLocked(room);
        captureVideoReviewLocked(room);
        if (MODE_GUESS_WORD.equals(room.settings.mode)) { finalizeGuessRoundLocked(room); }
        QuestionState current = currentClassicQuestionLocked(room);
        com.globits.richy.dto.BattleOnlineExerciseDto video = videoContent(current);
        int next = room.classicQuestionIndex + 1;
        com.globits.richy.dto.BattleOnlineExerciseDto nextVideo = next < room.classicQuestions.size()
                ? videoContent(room.classicQuestions.get(next)) : null;
        if (video != null && next < room.classicQuestions.size()) {
            room.videoPositionSeconds = Math.max(0D, video.videoTimeSeconds - VIDEO_RESUME_REWIND_SECONDS);
        }
        if (next >= room.classicQuestions.size()) {
            moveToNextVideoQuestionLocked(room);
        } else if (video != null && (nextVideo == null || !video.videoSourceId.equals(nextVideo.videoSourceId))) {
            // Let the host finish the remaining footage before starting another video or ending the match.
            room.videoPhase = "CONTINUING";
            setVideoDemonPausedLocked(room, true);
            room.questionEndsAt = 0L;
            room.videoRevision++;
        } else { moveToNextVideoQuestionLocked(room); }
    }

    private void startClassicQuestionLocked(
            RoomState room) {
        room.classicAnswerRevealed = false;
        room.currentClassicAnswers.clear();

        if (
            room.classicQuestionIndex < 0 ||
            room.classicQuestionIndex >=
                room.classicQuestions.size()
        ) {
            finishMatchLocked(room);
            return;
        }

        for (PlayerState player : room.players.values()) {
            player.answeredClassicIndex = -1;
        }

        room.classicCorrectAnswerCount = 0;
        room.currentGuessAnswers.clear();
        room.revealedGuessIndices.clear();

        if (room.videoSynchronized) {
            QuestionState question = currentClassicQuestionLocked(room);
            com.globits.richy.dto.BattleOnlineExerciseDto content = videoContent(question);
            room.videoRevision++;
            if (content != null) {
                int previous = room.classicQuestionIndex - 1;
                com.globits.richy.dto.BattleOnlineExerciseDto previousVideo = previous >= 0
                        ? videoContent(room.classicQuestions.get(previous)) : null;
                if (previousVideo == null || !content.videoSourceId.equals(previousVideo.videoSourceId)) {
                    room.videoPositionSeconds = 0D;
                }
                room.videoPhase = "WATCHING";
                setVideoDemonPausedLocked(room, true);
                room.questionTimerPaused = false;
                room.questionTimerRemainingMillis = 0L;
                room.questionEndsAt = 0L;
            } else { openVideoAnswerWindowLocked(room, room.settings.secondsPerQuestion); }
            room.guessPhase = GUESS_PHASE_QUESTION;
            if (MODE_GUESS_WORD.equals(room.settings.mode)) {
                room.guessAnswerRevealed = false; room.guessReviewEndsAt = 0L;
                room.lastGuessWord = null; room.lastGuessMeaning = null; room.lastGuessSequence = 0L; room.lastGuessAnswers.clear();
            }
            if (isCountdownLikeMode(room.settings.mode)) {
                for (PlayerState player : room.players.values()) { assignNextCountdownQuestionLocked(room, player); }
            }
            return;
        }

        if (MODE_GUESS_WORD.equals(room.settings.mode)) {
            room.guessPhase = GUESS_PHASE_QUESTION;
            room.guessAnswerRevealed = false;
            room.guessReviewEndsAt = 0L;
            room.lastGuessWord = null;
            room.lastGuessMeaning = null;
            room.lastGuessSequence = 0L;
            room.lastGuessAnswers.clear();
        }

        room.questionEndsAt =
                System.currentTimeMillis() +
                (
                    room.settings.secondsPerQuestion *
                    1000L
                );

        long classicAdvanceDelay = room.settings.secondsPerQuestion * 1000L + classicTimeoutGraceLocked(room) + 80L;

        scheduleClassicAdvance(
                room.code,
                room.classicQuestionIndex,
                classicAdvanceDelay
        );

        if (MODE_GUESS_WORD.equals(room.settings.mode)) {
            scheduleGuessReveal(room.code, room.classicQuestionIndex);
        }
    }


    private void scheduleGuessReveal(final String roomCode, final int expectedIndex) {
        cancelGuessRevealTimer(roomCode);
        ScheduledFuture<?> future = scheduler.scheduleAtFixedRate(
                new Runnable() {
                    @Override
                    public void run() {
                        revealRandomGuessLetter(roomCode, expectedIndex);
                    }
                },
                2L,
                2L,
                TimeUnit.SECONDS
        );
        guessRevealTimers.put(normalizeRoomCode(roomCode), future);
    }


    private void revealRandomGuessLetter(String roomCode, int expectedIndex) {
        RoomState room = rooms.get(normalizeRoomCode(roomCode));
        if (room == null) {
            cancelGuessRevealTimer(roomCode);
            return;
        }

        boolean changed = false;
        synchronized (room) {
            if (!PLAYING.equals(room.status) ||
                !MODE_GUESS_WORD.equals(room.settings.mode) ||
                !GUESS_PHASE_QUESTION.equals(room.guessPhase) ||
                room.classicQuestionIndex != expectedIndex) {
                cancelGuessRevealTimer(roomCode);
                return;
            }

            QuestionState question = currentClassicQuestionLocked(room);
            List<Integer> hidden = new ArrayList<Integer>();
            if (question != null && question.correctText != null) {
                for (int index = 0; index < question.correctText.length(); index++) {
                    char value = question.correctText.charAt(index);
                    if (Character.isLetterOrDigit(value) &&
                        !room.revealedGuessIndices.contains(index)) {
                        hidden.add(index);
                    }
                }
            }

            if (!hidden.isEmpty()) {
                room.revealedGuessIndices.add(hidden.get(random.nextInt(hidden.size())));
                changed = true;
            }
        }

        if (changed) {
            broadcastGeneric(room);
        } else {
            cancelGuessRevealTimer(roomCode);
        }
    }


    private void scheduleClassicAdvance(
            final String roomCode,
            final int expectedIndex,
            long delayMillis) {

        cancelClassicTimer(roomCode);

        ScheduledFuture<?> future =
                scheduler.schedule(
                    new Runnable() {
                        @Override
                        public void run() {
                            advanceClassicQuestion(
                                    roomCode,
                                    expectedIndex
                            );
                        }
                    },
                    Math.max(20L, delayMillis),
                    TimeUnit.MILLISECONDS
                );

        classicTimers.put(
                normalizeRoomCode(roomCode),
                future
        );
    }


    private void advanceClassicQuestion(
            String roomCode,
            int expectedIndex) {

        RoomState room =
                rooms.get(
                    normalizeRoomCode(roomCode)
                );

        if (room == null) {
            return;
        }

        synchronized (room) {
            if (
                !PLAYING.equals(room.status) ||
                (!room.videoSynchronized && !MODE_CLASSIC.equals(room.settings.mode) &&
                 !MODE_GUESS_WORD.equals(room.settings.mode)) ||
                room.classicQuestionIndex !=
                    expectedIndex
            ) {
                return;
            }

            if (room.videoSynchronized) {
                finishVideoAnswerWindowLocked(room);
            } else if (MODE_GUESS_WORD.equals(room.settings.mode)) {
                if (GUESS_PHASE_QUESTION.equals(room.guessPhase)) {
                    if (System.currentTimeMillis() < room.questionEndsAt + classicTimeoutGraceLocked(room) && !allConnectedClassicAnsweredLocked(room)) { return; }
                    recordUnansweredClassicPlayersLocked(room);
                    finalizeGuessRoundLocked(room);
                    cancelGuessRevealTimer(room.code);

                    if (GUESS_ADVANCE_HOST_CONTROL.equals(room.settings.guessAdvanceMode)) {
                        room.guessPhase = GUESS_PHASE_WAITING_HOST;
                        room.guessAnswerRevealed = false;
                        room.guessReviewEndsAt = 0L;
                        room.questionEndsAt = 0L;
                    } else {
                        room.guessPhase = GUESS_PHASE_REVIEW;
                        room.guessAnswerRevealed = true;
                        room.guessReviewEndsAt =
                                System.currentTimeMillis() + GUESS_REVIEW_DURATION_MS;
                        room.questionEndsAt = room.guessReviewEndsAt;
                        scheduleClassicAdvance(
                                room.code,
                                room.classicQuestionIndex,
                                GUESS_REVIEW_DURATION_MS + 80L
                        );
                    }
                } else if (GUESS_PHASE_REVIEW.equals(room.guessPhase)) {
                    if (System.currentTimeMillis() < room.guessReviewEndsAt) { return; }
                    advanceGuessQuestionLocked(room);
                }
            } else {
                if (room.classicAnswerRevealed) { return; }
                long remaining = room.questionEndsAt + classicTimeoutGraceLocked(room) - System.currentTimeMillis();
                if (remaining > 0L && !allConnectedClassicAnsweredLocked(room)) {
                    scheduleClassicAdvance(room.code, room.classicQuestionIndex, remaining + 80L);
                    return;
                }
                if (!room.classicAutoAdvance) {
                    revealClassicAnswerLocked(room);
                } else {
                    recordUnansweredClassicPlayersLocked(room);
                    advanceClassicRoundLocked(room);
                }
            }
        }

        broadcastGeneric(room);
    }


    private void advanceGuessQuestionLocked(RoomState room) {
        int next = room.classicQuestionIndex + 1;

        if (next >= room.classicQuestions.size()) {
            finishMatchLocked(room);
        } else {
            room.classicQuestionIndex = next;
            startClassicQuestionLocked(room);
        }
    }

    private void revealClassicAnswerLocked(RoomState room) {
        if (room.classicAnswerRevealed) { return; }
        cancelClassicTimer(room.code);
        long now = System.currentTimeMillis();
        room.questionEndsAt = room.questionTimerPaused ? now : Math.min(room.questionEndsAt, now);
        room.questionTimerPaused = false;
        room.questionTimerRemainingMillis = 0L;
        recordUnansweredClassicPlayersLocked(room);
        room.classicAnswerRevealed = true;
        if (room.videoSynchronized) {
            setVideoDemonPausedLocked(room, true);
            captureVideoReviewLocked(room);
            room.videoRevision++;
        }
    }

    private void captureVideoReviewLocked(RoomState room) {
        QuestionState question = currentClassicQuestionLocked(room);
        com.globits.richy.dto.BattleOnlineExerciseDto video = videoContent(question);
        if (video == null) { return; }
        com.globits.richy.dto.BattleOnlineVideoReviewDto review = new com.globits.richy.dto.BattleOnlineVideoReviewDto();
        review.questionSequence = room.classicQuestionIndex + 1L;
        review.videoQuestionRound = room.videoQuestionRound;
        review.videoSourceId = video.videoSourceId;
        review.questionPreview = org.springframework.web.util.HtmlUtils.htmlUnescape(clean(question.question).replaceAll("<[^>]*>", " "))
                .replace('\u00a0', ' ').replaceAll("\\s+", " ").trim();
        review.correctAnswer = question.exercise.correctSummary();
        for (PlayerState player : room.players.values()) {
            if (player.spectator) { continue; }
            review.studentAnswers.add(classicAnswerRow(player.username, displayName(player), room.currentClassicAnswers.get(player.username)));
        }
        room.videoReview = review;
    }

    private BattleOnlineClassicAnswerDto classicAnswerRow(String username, String name, ClassicAnswerState answer) {
        BattleOnlineClassicAnswerDto row = new BattleOnlineClassicAnswerDto();
        row.setUsername(username); row.setDisplayName(name);
        row.setAnswered(answer != null); row.setCorrect(answer != null && answer.correct);
        row.setAnswer(answer != null ? answer.answer : "");
        return row;
    }

    private com.globits.richy.dto.BattleOnlineVideoReviewDto copyVideoReview(com.globits.richy.dto.BattleOnlineVideoReviewDto value) {
        if (value == null) { return null; }
        com.globits.richy.dto.BattleOnlineVideoReviewDto copy = new com.globits.richy.dto.BattleOnlineVideoReviewDto();
        copy.questionSequence = value.questionSequence; copy.videoQuestionRound = value.videoQuestionRound;
        copy.videoSourceId = value.videoSourceId; copy.questionPreview = value.questionPreview; copy.correctAnswer = value.correctAnswer;
        for (BattleOnlineClassicAnswerDto row : value.studentAnswers) {
            copy.studentAnswers.add(classicAnswerRow(row.getUsername(), row.getDisplayName(), row.isAnswered()
                    ? new ClassicAnswerState(row.getAnswer(), row.isCorrect()) : null));
        }
        return copy;
    }

    private void validateVideoControlLocked(RoomState room, com.globits.richy.dto.BattleOnlineClassicControlDto control) {
        if (control == null) { throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Thiếu thao tác điều khiển câu hỏi."); }
        if (room.videoSynchronized && (control.getQuestionSequence() != room.classicQuestionIndex + 1L ||
                control.getVideoQuestionRound() != room.videoQuestionRound)) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Thao tác không còn khớp với lượt câu hỏi video.");
        }
    }

    @Override
    public BattleOnlineRoomDto setClassicAutoAdvance(String roomCode, String username, com.globits.richy.dto.BattleOnlineClassicControlDto control) {
        RoomState room = requireRoom(roomCode);
        synchronized (room) {
            requireHost(room, requireUsername(username)); requirePlaying(room);
            validateVideoControlLocked(room, control);
            return setClassicAutoAdvance(roomCode, username, control.isAutoAdvance());
        }
    }

    @Override
    public BattleOnlineRoomDto nextClassicQuestion(String roomCode, String username, com.globits.richy.dto.BattleOnlineClassicControlDto control) {
        RoomState room = requireRoom(roomCode);
        synchronized (room) {
            requireHost(room, requireUsername(username)); requirePlaying(room);
            validateVideoControlLocked(room, control);
            return nextClassicQuestion(roomCode, username, control.getQuestionSequence(), control.getQuestionEndsAt());
        }
    }

    @Override
    public BattleOnlineRoomDto setClassicAutoAdvance(String roomCode, String username, boolean enabled) {
        username = requireUsername(username); RoomState room = requireRoom(roomCode); BattleOnlineRoomDto result;
        synchronized (room) {
            requirePlaying(room); requireHost(room, username);
            if (!room.videoSynchronized && !MODE_CLASSIC.equals(room.settings.mode)) { throw new BattleOnlineException(HttpStatus.CONFLICT, "Auto chỉ dùng cho Classic hoặc bài tổng hợp có video."); }
            room.classicAutoAdvance = enabled;
            if (room.videoSynchronized) { room.videoRevision++; }
            if (enabled && room.classicAnswerRevealed) {
                room.classicAnswerRevealed = false;
                if (room.videoSynchronized) { finishVideoAnswerWindowLocked(room, true); }
                else { advanceClassicRoundLocked(room); }
            } else if ((!room.videoSynchronized || "ANSWERING".equals(room.videoPhase)) &&
                    !completeQuestionIfAllAnsweredLocked(room) && !room.questionTimerPaused && !room.classicAnswerRevealed) {
                scheduleClassicAdvance(room.code, room.classicQuestionIndex,
                        room.questionEndsAt - System.currentTimeMillis() + classicTimeoutGraceLocked(room) + 80L);
            }
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room); return result;
    }

    @Override
    public BattleOnlineRoomDto nextClassicQuestion(String roomCode, String username, long sequence, long questionEndsAt) {
        username = requireUsername(username); RoomState room = requireRoom(roomCode); BattleOnlineRoomDto result;
        synchronized (room) {
            requirePlaying(room); requireHost(room, username);
            if ((!room.videoSynchronized && !MODE_CLASSIC.equals(room.settings.mode)) || room.classicAutoAdvance || !room.classicAnswerRevealed ||
                    sequence != room.classicQuestionIndex + 1L || questionEndsAt != room.questionEndsAt) {
                throw new BattleOnlineException(HttpStatus.CONFLICT, "Chờ câu hỏi kết thúc và hiện đáp án trước khi Next câu.");
            }
            if (room.videoSynchronized) { finishVideoAnswerWindowLocked(room, true); }
            else { advanceClassicRoundLocked(room); }
            result = snapshotLocked(room, username);
        }
        broadcastGeneric(room); return result;
    }

    private void advanceClassicRoundLocked(RoomState room) {
        cancelClassicTimer(room.code);
        room.classicAnswerRevealed = false;
        if (room.classicQuestionIndex + 1 >= room.classicQuestions.size()) { finishMatchLocked(room); }
        else { room.classicQuestionIndex++; startClassicQuestionLocked(room); }
    }


    private void finalizeGuessRoundLocked(RoomState room) {
        QuestionState question = currentClassicQuestionLocked(room);
        if (question == null) {
            return;
        }

        room.lastGuessWord = question.correctText;
        room.lastGuessMeaning = question.meaning;
        room.lastGuessSequence = room.classicQuestionIndex + 1L;
        room.lastGuessAnswers.clear();

        for (PlayerState player : room.players.values()) {
            if (player.spectator) {
                continue;
            }

            GuessAnswerState answer = room.currentGuessAnswers.get(player.username);
            BattleOnlineGuessAnswerDto dto = new BattleOnlineGuessAnswerDto();
            dto.setUsername(player.username);
            dto.setDisplayName(displayName(player));
            dto.setAnswer(answer != null ? answer.answer : "");
            dto.setCorrect(answer != null && answer.correct);
            dto.setCorrectOrder(answer != null ? answer.correctOrder : 0);
            dto.setScoreDelta(answer != null ? answer.scoreDelta : 0D);
            room.lastGuessAnswers.add(dto);
        }

        Collections.sort(room.lastGuessAnswers, new Comparator<BattleOnlineGuessAnswerDto>() {
            @Override
            public int compare(BattleOnlineGuessAnswerDto left, BattleOnlineGuessAnswerDto right) {
                if (left.isCorrect() != right.isCorrect()) {
                    return left.isCorrect() ? -1 : 1;
                }
                int leftOrder = left.getCorrectOrder() > 0 ? left.getCorrectOrder() : Integer.MAX_VALUE;
                int rightOrder = right.getCorrectOrder() > 0 ? right.getCorrectOrder() : Integer.MAX_VALUE;
                return leftOrder - rightOrder;
            }
        });
    }


    /* =========================================================
       COUNTDOWN PLAYER RANDOM QUESTION
       ========================================================= */

    /**
     * COUNTDOWN và XIN TÍ TIỀN cho mỗi người một lịch may mắn riêng:
     * 4 lượt x2, 3 lượt x3 và 1 lượt x4 trong một trận. Các vị trí được
     * xáo độc lập để người chơi không cùng nhận hệ số ở một câu.
     */
    private void buildScoreMultiplierPlanLocked(
            RoomState room,
            PlayerState player) {

        player.scoreMultiplierPlan.clear();
        if (
            room == null ||
            player == null ||
            !(MODE_COUNTDOWN.equals(room.settings.mode) ||
              MODE_MONEY_BEG.equals(room.settings.mode))
        ) {
            return;
        }

        int positionCount = Math.max(8, displayTotal(room));
        List<Long> positions = new ArrayList<Long>();
        for (long position = 1L; position <= positionCount; position++) {
            positions.add(position);
        }
        Collections.shuffle(positions, random);

        List<Integer> multipliers = new ArrayList<Integer>();
        multipliers.add(2);
        multipliers.add(2);
        multipliers.add(2);
        multipliers.add(2);
        multipliers.add(3);
        multipliers.add(3);
        multipliers.add(3);
        multipliers.add(4);
        Collections.shuffle(multipliers, random);

        for (int index = 0; index < multipliers.size(); index++) {
            player.scoreMultiplierPlan.put(
                    positions.get(index),
                    multipliers.get(index)
            );
        }
    }


    private int scoreMultiplierForCurrentQuestion(
            RoomState room,
            PlayerState player) {

        if (
            room == null ||
            player == null ||
            !(MODE_COUNTDOWN.equals(room.settings.mode) ||
              MODE_MONEY_BEG.equals(room.settings.mode))
        ) {
            return 1;
        }

        Integer multiplier = player.scoreMultiplierPlan.get(
                player.currentQuestionSequence
        );
        return multiplier == null ? 1 : Math.max(1, multiplier);
    }


    private double applyScoreMultiplierLocked(
            RoomState room,
            PlayerState player,
            double scoreDelta,
            int multiplier) {

        if (
            scoreDelta <= 0D ||
            multiplier <= 1 ||
            !(MODE_COUNTDOWN.equals(room.settings.mode) ||
              MODE_MONEY_BEG.equals(room.settings.mode))
        ) {
            return scoreDelta;
        }

        double multiplied = roundScoreToOneDecimal(scoreDelta * multiplier);
        player.score = roundScoreToOneDecimal(
                player.score + multiplied - scoreDelta
        );
        return multiplied;
    }

    private List<String> normalizeDisabledSkillTypes(List<String> requested) {
        Set<String> disabled = new LinkedHashSet<String>();
        if (requested != null) {
            for (String value : requested) {
                String type = clean(value).toUpperCase(Locale.ROOT);
                if (SKILL_TYPES.contains(type)) { disabled.add(type); }
            }
        }
        return new ArrayList<String>(disabled);
    }

    private boolean isSkillEnabledLocked(RoomState room, String type) {
        return room.settings.skillsEnabled && type != null &&
                (!MODE_LUM_NGAY.equals(room.settings.mode) || GiftDropGame.SKILL_TYPES.contains(type)) &&
                (!MODE_DEMON_DEFENSE.equals(room.settings.mode) || !SKILL_STEAL_SCORE.equals(type)) &&
                (!SKILL_REDISTRIBUTE_SCORE.equals(type) || !room.settings.disabledSkillTypes.contains(SKILL_FREEZE)) &&
                !room.settings.disabledSkillTypes.contains(type);
    }

    private void buildCountdownSkillPlanLocked(RoomState room) {
        room.countdownSkillPlan.clear();
        if (!room.settings.skillsEnabled || MODE_LUM_NGAY.equals(room.settings.mode)) { return; }

        int total = displayTotal(room);

        if (total <= 0) {
            return;
        }

        Set<Integer> blocked = new LinkedHashSet<Integer>();
        if (MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
            String[] types = {SKILL_FREEZE, SKILL_BREAK_STREAK, SKILL_UNFREEZE};
            double[] rates = {0.07D, 0.05D, 0.025D};
            for (int index = 0; index < types.length; index++) {
                if (!isSkillEnabledLocked(room, types[index])) { continue; }
                List<Integer> positions = buildBalancedSkillPositions(total,
                        Math.max(1, (int) Math.round(total * rates[index])), blocked);
                for (Integer position : positions) {
                    room.countdownSkillPlan.put(position, types[index]);
                    blocked.add(position);
                }
            }
            addRedistributionToSkillPlanLocked(room, total);
            return;
        }
        int[] skillCounts = getCountdownSkillCounts(
                total,
                MODE_MONEY_BEG.equals(room.settings.mode)
        );
        int invertSkillCount = 0;

        if (MODE_ESCAPE_DUMB_DEMON.equals(room.settings.mode)) {
            /*
             * Mode hai đội không dùng CƯỚP ĐIỂM hoặc PHÁ STREAK.
             * ĐẢO LỘN chiếm trung bình 8% số lượt skill (luôn dưới 10%).
             * Phần còn lại được phân bổ cho FREEZE và FIRE_UP để tổng
             * tần suất skill vẫn tương đương COUNTDOWN.
             */
            int totalSkillCount = 0;

            for (int skillCount : skillCounts) {
                totalSkillCount += skillCount;
            }

            double expectedInvertCount =
                    totalSkillCount * ESCAPE_INVERT_SKILL_RATE;

            invertSkillCount = (int) Math.floor(expectedInvertCount);

            if (
                random.nextDouble() <
                    (expectedInvertCount - invertSkillCount)
            ) {
                invertSkillCount += 1;
            }

            int removedSkillCount = skillCounts[1] + skillCounts[2];
            invertSkillCount = Math.min(
                    removedSkillCount,
                    invertSkillCount
            );

            int[] replacementCycle = new int[] {0, 3};

            skillCounts[1] = 0;
            skillCounts[2] = 0;

            for (
                int index = 0;
                index < removedSkillCount - invertSkillCount;
                index++
            ) {
                skillCounts[replacementCycle[index % replacementCycle.length]] += 1;
            }
        }

        List<Integer> freezePositions =
                buildBalancedSkillPositions(
                    total,
                    skillCounts[0],
                    blocked
                );

        for (Integer position : freezePositions) {
            room.countdownSkillPlan.put(position, SKILL_FREEZE);
            blocked.add(position);
        }

        List<Integer> breakPositions =
                buildBalancedSkillPositions(
                    total,
                    skillCounts[1],
                    blocked
                );

        for (Integer position : breakPositions) {
            room.countdownSkillPlan.put(position, SKILL_BREAK_STREAK);
            blocked.add(position);
        }

        List<Integer> stealPositions =
                buildBalancedSkillPositions(
                    total,
                    skillCounts[2],
                    blocked
                );

        for (Integer position : stealPositions) {
            room.countdownSkillPlan.put(position, SKILL_STEAL_SCORE);
            blocked.add(position);
        }

        List<Integer> firePositions =
                buildBalancedSkillPositions(
                    total,
                    skillCounts[3],
                    blocked
                );

        for (Integer position : firePositions) {
            room.countdownSkillPlan.put(position, SKILL_FIRE_UP);
            blocked.add(position);
        }

        List<Integer> invertPositions =
                buildBalancedSkillPositions(
                    total,
                    invertSkillCount,
                    blocked
                );

        for (Integer position : invertPositions) {
            room.countdownSkillPlan.put(position, SKILL_INVERT);
            blocked.add(position);
        }

        List<Integer> moneyBegPositions =
                buildBalancedSkillPositions(
                    total,
                    skillCounts[4],
                    blocked
                );

        for (Integer position : moneyBegPositions) {
            room.countdownSkillPlan.put(position, SKILL_MONEY_BEG);
        }
        room.countdownSkillPlan.values().removeAll(room.settings.disabledSkillTypes);
        addRedistributionToSkillPlanLocked(room, total);
    }

    private void addRedistributionToSkillPlanLocked(RoomState room, int total) {
        if (!isSkillEnabledLocked(room, SKILL_REDISTRIBUTE_SCORE)) { return; }
        int freezes = Collections.frequency(room.countdownSkillPlan.values(), SKILL_FREEZE);
        int count = BattleScoreRedistribution.skillCount(freezes, random);
        for (Integer position : buildBalancedSkillPositions(total, count, room.countdownSkillPlan.keySet())) {
            room.countdownSkillPlan.put(position, SKILL_REDISTRIBUTE_SCORE);
        }
    }

    private int activateScoreRedistributionLocked(RoomState room, PlayerState actor, long now) {
        Map<String, Double> scoreChanges = new LinkedHashMap<>();
        int points = redistributeScoresLocked(room, now, scoreChanges);
        if (points > 0) {
            BattleOnlineEventDto event = addSkillEventLocked(room, SKILL_REDISTRIBUTE_SCORE, actor, actor, points, now);
            event.setScoreChanges(scoreChanges);
        }
        return points;
    }

    private BattleOnlineRoomDto.RedistributionChoice redistributionChoiceLocked(RoomState room, String eggId) {
        Map<String, Integer> donors = new LinkedHashMap<>();
        List<String> recipients = new ArrayList<>();
        List<PlayerState> ranking = rankedPlayerStatesLocked(room);
        if (ranking.size() >= 2) {
            int groupSize = Math.max(1, ranking.size() / 4);
            int firstRecipient = ranking.size() - groupSize;
            double highestRecipientScore = ranking.get(firstRecipient).score;
            for (int index = 0; index < groupSize; index++) {
                PlayerState donor = ranking.get(index);
                int points = BattleScoreRedistribution.donationPoints(donor.score);
                if (points > 0 && donor.score > highestRecipientScore) { donors.put(donor.username, points); }
                recipients.add(ranking.get(firstRecipient + index).username);
            }
        }
        return new BattleOnlineRoomDto.RedistributionChoice(eggId, donors, recipients);
    }

    // A null scoreChanges requests a preview without changing scores.
    private int redistributeScoresLocked(RoomState room, long now, Map<String, Double> scoreChanges) {
        if (MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
            return room.demonDefense == null ? 0 : room.demonDefense.redistributeTeamScores(demonGameTime(room, now), scoreChanges != null);
        }
        List<PlayerState> ranking = rankedPlayerStatesLocked(room);
        if (room.settings.teamCount < 2) {
            Map<PlayerState, Double> scores = new LinkedHashMap<>();
            for (PlayerState player : ranking) { scores.put(player, player.score); }
            Map<PlayerState, Integer> changes = BattleScoreRedistribution.calculate(scores);
            if (scoreChanges != null) {
                changes.forEach((player, points) -> applyRedistributionChange(player, points, scoreChanges));
            }
            return BattleScoreRedistribution.transferredPoints(changes);
        }

        Map<Integer, List<PlayerState>> teams = new LinkedHashMap<>();
        for (PlayerState player : ranking) {
            if (player.teamNumber >= 1 && player.teamNumber <= room.settings.teamCount) {
                teams.computeIfAbsent(player.teamNumber, number -> new ArrayList<>()).add(player);
            }
        }
        Map<Integer, Double> totals = new LinkedHashMap<>();
        Map<Integer, Integer> correctCounts = new LinkedHashMap<>();
        teams.forEach((number, members) -> {
            totals.put(number, roundScoreToOneDecimal(members.stream().mapToDouble(member -> member.score).sum()));
            correctCounts.put(number, members.stream().mapToInt(member -> member.correctCount).sum());
        });
        List<Integer> teamRanking = new ArrayList<>(teams.keySet());
        teamRanking.sort(Comparator.<Integer>comparingDouble(totals::get).reversed()
                .thenComparing(Comparator.<Integer>comparingInt(correctCounts::get).reversed())
                .thenComparingInt(Integer::intValue));
        Map<Integer, Double> rankedTotals = new LinkedHashMap<>();
        teamRanking.forEach(number -> rankedTotals.put(number, totals.get(number)));
        Map<Integer, Integer> changes = BattleScoreRedistribution.calculate(rankedTotals);
        if (scoreChanges != null) {
            changes.forEach((number, points) -> adjustMemberScores(teams.get(number), points, scoreChanges));
        }
        return BattleScoreRedistribution.transferredPoints(changes);
    }

    private void applyRedistributionChange(PlayerState player, double points, Map<String, Double> scoreChanges) {
        double previousScore = player.score;
        player.score = roundScoreToOneDecimal(previousScore + points);
        double change = roundScoreToOneDecimal(player.score - previousScore);
        if (change != 0D) { scoreChanges.put(player.username, change); }
    }

    private void adjustMemberScores(List<PlayerState> members, int points, Map<String, Double> scoreChanges) {
        if (points > 0) {
            int units = points * 10;
            for (int i = 0; i < members.size(); i++) {
                PlayerState member = members.get(members.size() - 1 - i);
                int share = units / members.size() + (i < units % members.size() ? 1 : 0);
                applyRedistributionChange(member, share / 10D, scoreChanges);
            }
            return;
        }
        long remaining = -10L * points;
        long total = members.stream().mapToLong(member -> Math.round(Math.max(0D, member.score) * 10D)).sum();
        for (PlayerState member : members) {
            if (remaining == 0L || total == 0L) { break; }
            long units = Math.round(Math.max(0D, member.score) * 10D);
            long share = Math.round((double) remaining * units / total);
            applyRedistributionChange(member, -share / 10D, scoreChanges);
            remaining -= share;
            total -= units;
        }
    }


    /**
     * Số câu càng lớn thì TỔNG tỉ lệ xuất hiện skill càng tăng.
     *
     * Tỉ lệ gốc:
     * 10-14 câu: 10% | 15-29: 16% | 30-49: 20%
     * 50-69: 24% | 70-89: 28% | 90-109: 32% | >=110: 36%.
     *
     * Tổng số skill thực tế được nhân 0.75, tương đương khoảng:
     * 7.5% | 12% | 15% | 18% | 21% | 24% | 27%.
     *
     * Không đặt trần số lượng tuyệt đối, nên phòng 200 câu luôn có nhiều
     * skill hơn phòng 100 câu và không còn bị tụt tỉ lệ vì chạm giới hạn.
     * COUNTDOWN thường chia 4 skill theo vòng ưu tiên. Riêng XIN TÍ TIỀN
     * dành xấp xỉ 17% tổng số lượt skill cho HACK/MONEY_BEG.
     */
    private int[] getCountdownSkillCounts(
            int total,
            boolean includeMoneyBeg) {

        int[] counts = new int[] {0, 0, 0, 0, 0};

        if (total < 10) {
            return counts;
        }

        double totalRate =
                total >= 110 ? 0.36D :
                total >= 90 ? 0.32D :
                total >= 70 ? 0.28D :
                total >= 50 ? 0.24D :
                total >= 30 ? 0.20D :
                total >= 15 ? 0.16D : 0.10D;

        /* buildBalancedSkillPositions dùng các vị trí từ 3 đến total - 3. */
        int availablePositions = Math.max(0, total - 5);
        int totalSkillCount = Math.min(
                availablePositions,
                Math.max(
                    1,
                    (int) Math.round(
                        total *
                        totalRate *
                        COUNTDOWN_SKILL_RATE_FACTOR
                    )
                )
        );

        /*
         * Trong mode XIN TÍ TIỀN, HACK/MONEY_BEG chiếm xấp xỉ 17%
         * tổng số skill; phần còn lại giữ cách chia skill COUNTDOWN cũ.
         */
        double expectedMoneyBegCount = includeMoneyBeg
                ? totalSkillCount * MONEY_BEG_SKILL_RATE
                : 0D;

        int moneyBegCount = (int) Math.floor(expectedMoneyBegCount);

        if (
            includeMoneyBeg &&
            random.nextDouble() <
                (expectedMoneyBegCount - moneyBegCount)
        ) {
            moneyBegCount += 1;
        }

        moneyBegCount = Math.min(totalSkillCount, moneyBegCount);
        counts[4] = moneyBegCount;

        int regularSkillCount = totalSkillCount - moneyBegCount;
        int[] firstRound = new int[] {0, 3, 1, 2};
        int assigned = 0;

        while (assigned < regularSkillCount && assigned < firstRound.length) {
            counts[firstRound[assigned]] += 1;
            assigned += 1;
        }

        /*
         * Vòng lặp sau giữ FREEZE phổ biến nhất, FIRE_UP/BREAK_STREAK ở mức
         * trung bình và STEAL_SCORE hiếm nhất.
         */
        int[] weightedCycle = new int[] {0, 3, 1, 0, 3, 2, 1, 0};
        int cycleIndex = 0;

        while (assigned < regularSkillCount) {
            counts[weightedCycle[cycleIndex]] += 1;
            assigned += 1;
            cycleIndex = (cycleIndex + 1) % weightedCycle.length;
        }

        return counts;
    }


    private List<Integer> buildBalancedSkillPositions(
            int total,
            int skillCount,
            Set<Integer> blocked) {

        List<Integer> candidates = new ArrayList<Integer>();

        if (skillCount <= 0) {
            return candidates;
        }

        int firstAllowed = 3;
        int lastAllowed = total - 3;

        for (int index = firstAllowed; index <= lastAllowed; index++) {
            if (blocked == null || !blocked.contains(index)) {
                candidates.add(index);
            }
        }

        if (candidates.isEmpty()) {
            return candidates;
        }

        skillCount = Math.min(skillCount, candidates.size());

        List<Integer> result = new ArrayList<Integer>();
        double segmentSize = candidates.size() / (double) skillCount;

        for (int segmentIndex = 0; segmentIndex < skillCount; segmentIndex++) {
            int start = (int) Math.floor(segmentIndex * segmentSize);
            int end = (int) Math.floor((segmentIndex + 1) * segmentSize) - 1;

            if (segmentIndex == skillCount - 1) {
                end = candidates.size() - 1;
            }

            end = Math.max(start, end);

            int picked = start + random.nextInt(end - start + 1);
            result.add(candidates.get(picked));
        }

        return result;
    }


    private int countSkillTargetsLocked(
            RoomState room,
            PlayerState actor) {

        return countSkillTargetsLocked(
                room,
                actor,
                actor != null ? actor.pendingSkillType : null
        );
    }


    private int countSkillTargetsLocked(
            RoomState room,
            PlayerState actor,
            String skillType) {

        int count = 0;

        for (PlayerState player : room.players.values()) {
            if (isSkillTargetEligibleLocked(
                    room,
                    actor,
                    player,
                    skillType
            )) {
                count += 1;
            }
        }

        return count;
    }


    private boolean isSkillTargetEligibleLocked(
            RoomState room,
            PlayerState actor,
            PlayerState candidate,
            String skillType) {

        if (
            candidate == null ||
            candidate == actor ||
            candidate.spectator ||
            !candidate.connected
        ) {
            return false;
        }

        if (MODE_LUM_NGAY.equals(room.settings.mode) && room.giftDrop != null &&
                room.giftDrop.skillImmunityEndsAt(candidate.username) > System.currentTimeMillis()) { return false; }

        if (MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
            if (room.demonDefense == null || room.demonDefense.isEliminated(candidate.teamNumber) ||
                    actor == null || room.demonDefense.isEliminated(actor.teamNumber)) { return false; }
            if (SKILL_UNFREEZE.equals(skillType)) {
                return actor.teamNumber == candidate.teamNumber && candidate.frozenUntil > System.currentTimeMillis();
            }
        }

        if (
            room.settings.teamCount >= 2 &&
            actor != null &&
            actor.teamNumber >= 1 &&
            actor.teamNumber == candidate.teamNumber
        ) {
            return false;
        }

        return !SKILL_MONEY_BEG.equals(skillType) ||
                !isBlank(candidate.currentPassword);
    }


    private boolean releasePendingSkillWhenNoTargetLocked(
            RoomState room,
            PlayerState actor) {

        if (
            actor.pendingSkillType == null ||
            SKILL_RESET_PASSWORD.equals(actor.pendingSkillType) ||
            SKILL_REDISTRIBUTE_SCORE.equals(actor.pendingSkillType) ||
            actor.pendingPasswordGuessTargetUsername != null ||
            countSkillTargetsLocked(room, actor) > 0
        ) {
            return false;
        }

        actor.pendingSkillType = null;
        actor.pendingSkillTargetUsernames.clear();

        if (!MODE_LUM_NGAY.equals(room.settings.mode) || actor.currentQuestion == null) {
            assignNextCountdownQuestionLocked(room, actor);
        }

        return true;
    }


    /**
     * Tạo tối đa 4 mục tiêu và lưu trong state của người nhận skill:
     * - 2 slot đầu random đều giữa mọi đối thủ đang online.
     * - các slot còn lại random theo trọng số; hạng 1 và hạng 2 có
     *   trọng số 1.4, các hạng khác có trọng số 1.0.
     *
     * Danh sách được lưu server-side để refresh trình duyệt không thể
     * random lại và useSkill chỉ chấp nhận đúng một trong các mục tiêu này.
     */
    private void preparePendingSkillTargetsLocked(
            RoomState room,
            PlayerState actor) {
        prepareSkillTargetsLocked(room, actor, actor.pendingSkillType, actor.pendingSkillTargetUsernames);
    }

    private void prepareSkillTargetsLocked(RoomState room, PlayerState actor, String skillType, List<String> targets) {

        targets.clear();

        List<PlayerState> rankedPlayers =
                rankedPlayerStatesLocked(room);

        Map<String, Integer> rankByUsername =
                new LinkedHashMap<String, Integer>();

        List<PlayerState> pool =
                new ArrayList<PlayerState>();

        for (int index = 0; index < rankedPlayers.size(); index++) {
            PlayerState candidate = rankedPlayers.get(index);

            rankByUsername.put(
                    candidate.username,
                    index + 1
            );

            if (isSkillTargetEligibleLocked(
                    room,
                    actor,
                    candidate,
                    skillType
            )) {
                pool.add(candidate);
            }
        }

        int targetCount = Math.min(
                SKILL_TARGET_CANDIDATE_COUNT,
                pool.size()
        );

        List<String> selected =
                new ArrayList<String>();

        int pureRandomSlots = Math.min(
                SKILL_TARGET_RANDOM_SLOT_COUNT,
                targetCount
        );

        while (
            selected.size() < pureRandomSlots &&
            !pool.isEmpty()
        ) {
            PlayerState picked = pool.remove(
                    random.nextInt(pool.size())
            );

            selected.add(picked.username);
        }

        while (
            selected.size() < targetCount &&
            !pool.isEmpty()
        ) {
            PlayerState picked =
                    removeWeightedSkillTarget(
                        pool,
                        rankByUsername
                    );

            if (picked == null) {
                break;
            }

            selected.add(picked.username);
        }

        /* Không để UI biết slot nào là random đều / random trọng số. */
        Collections.shuffle(selected, random);

        targets.addAll(selected);
    }


    private void ensurePendingSkillTargetsLocked(
            RoomState room,
            PlayerState actor) {

        if (
            actor.pendingSkillType == null ||
            SKILL_RESET_PASSWORD.equals(actor.pendingSkillType) ||
            SKILL_REDISTRIBUTE_SCORE.equals(actor.pendingSkillType) ||
            actor.pendingPasswordGuessTargetUsername != null
        ) {
            actor.pendingSkillTargetUsernames.clear();
            return;
        }
        ensureSkillTargetsLocked(room, actor, actor.pendingSkillType, actor.pendingSkillTargetUsernames);
    }

    private void ensureRottenEggTargetsLocked(RoomState room, PlayerState actor) {
        if (!PLAYING.equals(room.status) || !MODE_LUM_NGAY.equals(room.settings.mode) || room.giftOpening
                || room.videoSynchronized || !room.settings.skillsEnabled || room.giftDrop == null || actor.spectator
                || room.giftDrop.rottenEggCount(actor.username) < GiftDropGame.ROTTEN_EGG_THROW_COST) {
            actor.rottenEggTargetUsernames.clear();
            return;
        }
        ensureSkillTargetsLocked(room, actor, SKILL_ROTTEN_EGG_THROW, actor.rottenEggTargetUsernames);
    }

    private void ensureSkillTargetsLocked(RoomState room, PlayerState actor, String skillType, List<String> targets) {

        List<PlayerState> rankedPlayers =
                rankedPlayerStatesLocked(room);

        Map<String, PlayerState> eligibleByUsername =
                new LinkedHashMap<String, PlayerState>();

        Map<String, Integer> rankByUsername =
                new LinkedHashMap<String, Integer>();

        for (int index = 0; index < rankedPlayers.size(); index++) {
            PlayerState candidate = rankedPlayers.get(index);

            rankByUsername.put(
                    candidate.username,
                    index + 1
            );

            if (isSkillTargetEligibleLocked(
                    room,
                    actor,
                    candidate,
                    skillType
            )) {
                eligibleByUsername.put(
                        candidate.username,
                        candidate
                );
            }
        }

        int targetCount = Math.min(
                SKILL_TARGET_CANDIDATE_COUNT,
                eligibleByUsername.size()
        );

        List<String> validExisting =
                new ArrayList<String>();

        for (String targetUsername : targets) {
            if (
                eligibleByUsername.containsKey(targetUsername) &&
                !validExisting.contains(targetUsername)
            ) {
                validExisting.add(targetUsername);
            }
        }

        targets.clear();
        targets.addAll(validExisting);

        if (
            targets.isEmpty() &&
            targetCount > 0
        ) {
            prepareSkillTargetsLocked(room, actor, skillType, targets);
            return;
        }

        List<PlayerState> refillPool =
                new ArrayList<PlayerState>();

        for (PlayerState candidate : eligibleByUsername.values()) {
            if (
                !targets.contains(
                    candidate.username
                )
            ) {
                refillPool.add(candidate);
            }
        }

        while (
            targets.size() < targetCount &&
            !refillPool.isEmpty()
        ) {
            PlayerState picked =
                    removeWeightedSkillTarget(
                        refillPool,
                        rankByUsername
                    );

            if (picked == null) {
                break;
            }

            targets.add(
                    picked.username
            );
        }
    }


    private List<PlayerState> rankedPlayerStatesLocked(
            RoomState room) {

        List<PlayerState> players =
                new ArrayList<PlayerState>();

        for (PlayerState player : room.players.values()) {
            if (!player.spectator) {
                players.add(player);
            }
        }

        Collections.sort(
                players,
                new Comparator<PlayerState>() {
                    @Override
                    public int compare(
                            PlayerState left,
                            PlayerState right) {

                        if (left.score != right.score) {
                            return Double.compare(
                                    right.score,
                                    left.score
                            );
                        }

                        if (
                            left.correctCount !=
                            right.correctCount
                        ) {
                            return right.correctCount -
                                    left.correctCount;
                        }

                        return safe(left.username)
                                .compareToIgnoreCase(
                                    safe(right.username)
                                );
                    }
                }
        );

        return players;
    }


    private PlayerState removeWeightedSkillTarget(
            List<PlayerState> pool,
            Map<String, Integer> rankByUsername) {

        if (pool == null || pool.isEmpty()) {
            return null;
        }

        double totalWeight = 0D;

        for (PlayerState candidate : pool) {
            Integer rank = rankByUsername.get(candidate.username);

            totalWeight +=
                    rank != null && rank <= 2
                            ? SKILL_TOP_RANK_WEIGHT
                            : 1D;
        }

        double ticket = random.nextDouble() * totalWeight;

        for (int index = 0; index < pool.size(); index++) {
            PlayerState candidate = pool.get(index);
            Integer rank = rankByUsername.get(candidate.username);

            ticket -=
                    rank != null && rank <= 2
                            ? SKILL_TOP_RANK_WEIGHT
                            : 1D;

            if (ticket < 0D) {
                return pool.remove(index);
            }
        }

        return pool.remove(pool.size() - 1);
    }


    private BattleOnlineEventDto addSkillEventLocked(
            RoomState room,
            String skillType,
            PlayerState actor,
            PlayerState target,
            double amount,
            long createdAt) {

        BattleOnlineEventDto event = new BattleOnlineEventDto();

        event.setId(++room.nextEventId);
        event.setType(skillType);
        event.setActorUsername(actor.username);
        event.setActorDisplayName(actor.displayName);
        event.setTargetUsername(target.username);
        event.setTargetDisplayName(target.displayName);
        event.setAmount(amount);
        event.setCreatedAt(createdAt);

        String actorName = displayName(actor);
        String targetName = displayName(target);

        if (SKILL_FREEZE.equals(skillType)) {
            event.setMessage(
                    actorName + " vừa đóng băng " + targetName + " trong 3 giây."
            );
        } else if (SKILL_INVERT.equals(skillType)) {
            event.setMessage(
                    actorName + " vừa đảo ngược màn hình của " + targetName +
                    " trong 7 giây."
            );
        } else if (SKILL_BREAK_STREAK.equals(skillType)) {
            event.setMessage(
                    actorName + (MODE_DEMON_DEFENSE.equals(room.settings.mode)
                            ? " vừa trừ " + (int) amount + " streak của " : " vừa phá streak của ") + targetName + "."
            );
        } else if (SKILL_ROTTEN_EGG_THROW.equals(skillType)) {
            event.setMessage(actorName + " vừa ném trứng thối vào " + targetName + ".");
        } else if (SKILL_UNFREEZE.equals(skillType)) {
            event.setMessage(actorName + " vừa giải băng cho " + targetName + ".");
        } else if (SKILL_REDISTRIBUTE_SCORE.equals(skillType)) {
            event.setMessage(actorName + " vừa chuyển " + formatScore(amount) + " điểm từ nhóm đầu sang nhóm cuối.");
        } else if (SKILL_STEAL_SCORE.equals(skillType)) {
            event.setMessage(
                    actorName + " vừa cướp " + formatScore(amount) +
                    " điểm của " + targetName + "."
            );
        } else if (SKILL_FIRE_UP.equals(skillType)) {
            if (MODE_ESCAPE_DUMB_DEMON.equals(room.settings.mode)) {
                event.setMessage(
                        actorName +
                        " vừa kích hoạt CHÁY LÊN: câu đúng đẩy QUỶ NGU " +
                        (isDoubleActionPlayerLocked(room, actor) ? 4 : 2) +
                        " bước trong 15 giây."
                );
            } else {
                event.setMessage(
                        actorName + " vừa kích hoạt CHÁY LÊN x1.2 trong 15 giây."
                );
            }
        } else if (SKILL_RESET_PASSWORD.equals(skillType)) {
            event.setMessage(
                    actorName + " vừa dùng skill ĐẶT LẠI MẬT KHẨU."
            );
        }

        room.recentEvents.add(0, event);

        while (room.recentEvents.size() > MAX_RECENT_EVENTS) {
            room.recentEvents.remove(room.recentEvents.size() - 1);
        }
        return event;
    }


    private void addPasswordGuessEventLocked(
            RoomState room,
            PlayerState actor,
            PlayerState target,
            boolean correct,
            double amount,
            long createdAt) {

        BattleOnlineEventDto event = new BattleOnlineEventDto();

        event.setId(++room.nextEventId);
        event.setType(SKILL_MONEY_BEG);
        event.setActorUsername(actor.username);
        event.setActorDisplayName(actor.displayName);
        event.setTargetUsername(target != null ? target.username : null);
        event.setTargetDisplayName(target != null ? target.displayName : null);
        event.setAmount(amount);
        event.setCreatedAt(createdAt);

        String actorName = displayName(actor);
        String targetName = displayName(target);

        if (correct) {
            event.setMessage(
                    actorName + " đoán đúng mật khẩu và xin được " +
                    formatScore(amount) + " điểm của " + targetName + "."
            );
        } else {
            event.setMessage(
                    actorName + " đoán sai mật khẩu của " + targetName +
                    ", không xin được điểm."
            );
        }

        room.recentEvents.add(0, event);

        while (room.recentEvents.size() > MAX_RECENT_EVENTS) {
            room.recentEvents.remove(room.recentEvents.size() - 1);
        }
    }


    private String displayName(PlayerState player) {
        if (player == null) {
            return "Người chơi";
        }

        return isBlank(player.displayName)
                ? "Người chơi"
                : player.displayName;
    }


    private String formatScore(double value) {
        if (value == Math.floor(value)) {
            return String.valueOf((long) value);
        }

        return String.valueOf(value);
    }


    private double roundScoreToOneDecimal(double value) {
        return Math.round(value * 10D) / 10D;
    }

    private void assignNextCountdownQuestionLocked(
            RoomState room,
            PlayerState player) {

        if (room.giftOpening || room.findMistakesQuestion != null) {
            player.currentQuestion = null;
            player.currentSkillType = null;
            return;
        }
        if (!room.videoSynchronized && room.matchEndsAt > 0L && System.currentTimeMillis() >= room.matchEndsAt) { return; }

        if (room.videoSynchronized) {
            QuestionState shared = currentClassicQuestionLocked(room);
            if (shared == null || player.spectator || player.answeredClassicIndex == room.classicQuestionIndex) {
                player.currentQuestion = null;
                return;
            }
            if (player.currentQuestionSequence != room.classicQuestionIndex + 1L || player.currentQuestion == null) {
                player.currentQuestionSequence = room.classicQuestionIndex;
                setCurrentCountdownQuestionLocked(room, player, shared);
            }
            return;
        }

        if (player.spectator || (MODE_DEMON_DEFENSE.equals(room.settings.mode) &&
                room.demonDefense != null && room.demonDefense.isEliminated(player.teamNumber))) {
            player.currentQuestion = null;
            player.currentSkillType = null;
            player.pendingSkillType = null;
            player.pendingSkillTargetUsernames.clear();
            return;
        }

        if (
            player.pendingSkillType != null ||
            player.passwordSelectionRequired ||
            player.pendingPasswordGuessTargetUsername != null
        ) {
            player.currentQuestion = null;
            player.currentSkillType = null;
            return;
        }

        if (
            !PLAYING.equals(room.status) ||
            !isCountdownLikeMode(room.settings.mode) ||
            System.currentTimeMillis() >=
                room.matchEndsAt
        ) {
            player.currentQuestion = null;
            return;
        }

        /*
         * Ưu tiên câu ôn lại đã đến hạn trước câu random thông thường.
         * next sequence được dùng để đảm bảo có đủ 5-7 câu xen giữa.
         */
        QuestionState dueReviewQuestion =
                findCountdownReviewQuestionLocked(
                        room,
                        player,
                        true
                );

        if (dueReviewQuestion != null) {
            setCurrentCountdownQuestionLocked(
                    room,
                    player,
                    dueReviewQuestion
            );

            return;
        }

        int maxAttempts =
                Math.max(
                    12,
                    room.rawQuestions.size() * 2
                );

        int attempts = 0;

        while (attempts < maxAttempts) {
            attempts += 1;

            if (player.pendingWordIds.isEmpty()) {
                refillCountdownPendingLocked(
                        room,
                        player
                );
            }

            if (player.pendingWordIds.isEmpty()) {
                /*
                 * Pool quá nhỏ hoặc mọi từ đều đang chờ ôn lại:
                 * không để client bị treo currentQuestion = null.
                 * Khi không đủ 5 câu khác, lấy câu có hạn gần nhất.
                 */
                QuestionState fallbackReviewQuestion =
                        findCountdownReviewQuestionLocked(
                                room,
                                player,
                                false
                        );

                if (fallbackReviewQuestion != null) {
                    setCurrentCountdownQuestionLocked(
                            room,
                            player,
                            fallbackReviewQuestion
                    );
                } else {
                    assignEmergencyCountdownQuestionLocked(
                            room,
                            player
                    );
                }

                return;
            }

            Long wordId =
                    player.pendingWordIds.remove(
                        player.pendingWordIds.size() - 1
                    );

            QuestionState prepared =
                    room.preparedQuestions.get(
                        wordId
                    );

            if (prepared == null) {
                continue;
            }

            /*
             * Câu đã sai do review queue quản lý, không cho random thường
             * lấy lại sớm hơn mốc 5-7 câu.
             */
            if (
                player.countdownReviewQuestions
                    .containsKey(wordId)
            ) {
                continue;
            }

            if (
                !isExerciseQuestionOrderFixed(room) && isCurrentQuestionUsedByOtherPlayerLocked(
                    room,
                    player,
                    wordId
                ) &&
                room.countdownQuestionIds.size() >
                    countConnectedPlayersLocked(room)
            ) {
                /*
                 * Nếu pool đủ lớn, tránh 2 người đang nhìn
                 * cùng một từ ở COUNTDOWN. Tuy nhiên khi đây là
                 * từ cuối cùng trong vòng của người chơi thì phải
                 * phát luôn; đưa lại vào danh sách lúc này sẽ lặp
                 * đến maxAttempts và làm currentQuestion = null.
                 */
                if (!player.pendingWordIds.isEmpty()) {
                    player.pendingWordIds.add(
                            0,
                            wordId
                    );

                    continue;
                }
            }

            setCurrentCountdownQuestionLocked(
                    room,
                    player,
                    prepared
            );

            return;
        }

        /*
         * Không recurse vô hạn nếu dữ liệu có quá nhiều nghĩa trùng.
         * Nếu pool thường tạm thời không chọn được, dùng câu ôn gần nhất
         * để phía client vẫn luôn nhận được một câu hợp lệ.
         */
        QuestionState fallbackReviewQuestion =
                findCountdownReviewQuestionLocked(
                        room,
                        player,
                        false
                );

        if (fallbackReviewQuestion != null) {
            setCurrentCountdownQuestionLocked(
                    room,
                    player,
                    fallbackReviewQuestion
            );
        } else {
            assignEmergencyCountdownQuestionLocked(
                    room,
                    player
            );
        }
    }


    /*
     * Lưới an toàn cho COUNTDOWN và THOÁT KHỎI QUỶ NGU.
     * Trong mọi trường hợp pool tạm thời không chọn được câu, người chơi
     * vẫn phải nhận một câu riêng tiếp theo thay vì currentQuestion = null.
     */
    private void assignEmergencyCountdownQuestionLocked(
            RoomState room,
            PlayerState player) {

        List<QuestionState> candidates =
                new ArrayList<QuestionState>();

        for (Long id : room.countdownQuestionIds) {
            QuestionState candidate = room.preparedQuestions.get(id);
            if (candidate != null) {
                candidates.add(candidate);
            }
        }

        if (!isExerciseQuestionOrderFixed(room)) { Collections.shuffle(candidates, random); }

        QuestionState selected = null;

        for (QuestionState candidate : candidates) {
            if (
                candidate != null &&
                (isExerciseQuestionOrderFixed(room) || !isCurrentQuestionUsedByOtherPlayerLocked(
                    room,
                    player,
                    candidate.id
                ))
            ) {
                selected = candidate;
                break;
            }
        }

        if (selected == null && !candidates.isEmpty()) {
            selected = candidates.get(0);
        }

        if (selected != null) {
            setCurrentCountdownQuestionLocked(
                    room,
                    player,
                    selected
            );
        } else {
            player.currentQuestion = null;
            player.currentSkillType = null;
        }
    }


    private void setCurrentCountdownQuestionLocked(
            RoomState room,
            PlayerState player,
            QuestionState prepared) {

        QuestionState question =
                copyQuestionState(prepared);

        player.currentQuestionSequence += 1L;

        question.sequence =
                player.currentQuestionSequence;

        player.currentQuestion =
                question;

        int skillCycleSize =
                Math.max(
                        1,
                        displayTotal(room)
                );

        int skillPosition =
                (int) (
                    (player.currentQuestionSequence - 1L) %
                    skillCycleSize
                );

        if (
            isSkillEnabledLocked(room, SKILL_RESET_PASSWORD) &&
            MODE_MONEY_BEG.equals(room.settings.mode) &&
            !player.passwordResetSkillIssued &&
            System.currentTimeMillis() >= room.passwordResetAvailableAt
        ) {
            /*
             * Câu đầu tiên của riêng mỗi người chơi được cấp sau mốc nửa trận
             * mang RESET_PASSWORD. Đánh dấu ngay lúc xuất hiện để mỗi người
             * chỉ thấy đúng 1 lần; trả lời sai thì lượt của chính người đó
             * cũng được xem là đã dùng mất, không ảnh hưởng người chơi khác.
             */
            player.currentSkillType = SKILL_RESET_PASSWORD;
            player.passwordResetSkillIssued = true;
        } else {
            String plannedSkill = room.countdownSkillPlan.get(skillPosition);
            player.currentSkillType = !MODE_LUM_NGAY.equals(room.settings.mode) && isSkillEnabledLocked(room, plannedSkill)
                    && (!SKILL_REDISTRIBUTE_SCORE.equals(plannedSkill)
                        || redistributeScoresLocked(room, System.currentTimeMillis(), null) > 0) ? plannedSkill : null;
        }

        player.uniqueWordIds.add(
                prepared.id
        );
    }


    private void updateCountdownReviewStateLocked(
            PlayerState player,
            QuestionState question,
            boolean correct) {

        if (
            question == null ||
            question.id == null
        ) {
            return;
        }

        if (correct) {
            /*
             * Đúng ở lần ôn lại (hoặc gặp lại bằng luồng hợp lệ)
             * thì hoàn tất câu này, không hỏi lại nữa.
             */
            player.countdownReviewQuestions.remove(
                    question.id
            );

            return;
        }

        int gap =
                COUNTDOWN_REVIEW_MIN_GAP +
                random.nextInt(
                    COUNTDOWN_REVIEW_MAX_GAP -
                    COUNTDOWN_REVIEW_MIN_GAP +
                    1
                );

        CountdownReviewState review =
                player.countdownReviewQuestions.get(
                        question.id
                );

        if (review == null) {
            review = new CountdownReviewState();
            review.questionId = question.id;

            player.countdownReviewQuestions.put(
                    question.id,
                    review
            );
        }

        /*
         * +1 vì cần đủ gap câu khác ở giữa:
         * sai tại S, câu S+1..S+gap là câu xen giữa,
         * câu ôn lại sớm nhất là S+gap+1.
         */
        review.dueSequence =
                player.currentQuestionSequence +
                gap +
                1L;
    }


    private QuestionState findCountdownReviewQuestionLocked(
            RoomState room,
            PlayerState player,
            boolean dueOnly) {

        if (player.countdownReviewQuestions.isEmpty()) {
            return null;
        }

        long nextSequence =
                player.currentQuestionSequence + 1L;

        CountdownReviewState selected = null;
        List<Long> invalidQuestionIds =
                new ArrayList<Long>();

        for (
            Map.Entry<Long, CountdownReviewState> entry :
                player.countdownReviewQuestions.entrySet()
        ) {
            QuestionState prepared =
                    room.preparedQuestions.get(
                            entry.getKey()
                    );

            if (prepared == null) {
                invalidQuestionIds.add(
                        entry.getKey()
                );
                continue;
            }

            CountdownReviewState review =
                    entry.getValue();

            if (
                review == null ||
                (
                    dueOnly &&
                    review.dueSequence > nextSequence
                )
            ) {
                continue;
            }

            if (
                selected == null ||
                review.dueSequence < selected.dueSequence
            ) {
                selected = review;
            }
        }

        for (Long invalidId : invalidQuestionIds) {
            player.countdownReviewQuestions.remove(
                    invalidId
            );
        }

        return selected == null
                ? null
                : room.preparedQuestions.get(
                        selected.questionId
                );
    }


    private void refillCountdownPendingLocked(
            RoomState room,
            PlayerState player) {

        List<Long> unseen =
                new ArrayList<Long>();

        for (Long id : room.countdownQuestionIds) {
            if (
                !player.uniqueWordIds.contains(id) &&
                !player.countdownReviewQuestions
                    .containsKey(id)
            ) {
                unseen.add(id);
            }
        }

        /*
         * Đã gặp toàn bộ số từ hiện có:
         * - nếu server còn preload: review lại pool hiện tại,
         *   batch mới khi tới sẽ được append riêng.
         * - nếu đã load hết: bắt đầu vòng review mới.
         */
        if (unseen.isEmpty()) {
            for (Long id : room.countdownQuestionIds) {
                if (
                    !player.countdownReviewQuestions
                        .containsKey(id)
                ) {
                    unseen.add(id);
                }
            }
        }

        if (isExerciseQuestionOrderFixed(room)) {
            // Pending questions are consumed from the end of the list.
            Collections.reverse(unseen);
        } else {
            Collections.shuffle(unseen, random);
        }

        player.pendingWordIds.clear();
        player.pendingWordIds.addAll(
                unseen
        );
    }


    private void appendNewWordsToCountdownPlayersLocked(
            RoomState room,
            List<Long> newIds) {

        if (
            !PLAYING.equals(room.status) ||
            !isCountdownLikeMode(room.settings.mode) ||
            newIds == null ||
            newIds.isEmpty()
        ) {
            return;
        }

        for (PlayerState player : room.players.values()) {
            if (player.spectator) {
                continue;
            }

            List<Long> append =
                    new ArrayList<Long>();

            for (Long id : newIds) {
                if (
                    room.countdownQuestionIds.contains(id) &&
                    !player.uniqueWordIds.contains(id) &&
                    !player.pendingWordIds.contains(id)
                ) {
                    append.add(id);
                }
            }

            Collections.shuffle(
                    append,
                    random
            );

            player.pendingWordIds.addAll(
                    append
            );

            if (
                player.connected &&
                player.currentQuestion == null
            ) {
                assignNextCountdownQuestionLocked(
                        room,
                        player
                );
            }
        }
    }


    /* =========================================================
       COUNTDOWN MATCH TIMER
       ========================================================= */

    private void ensureDemonHostSpectatorLocked(RoomState room) {
        if (!MODE_DEMON_DEFENSE.equals(room.settings.mode)) { return; }
        PlayerState host = room.players.get(room.hostUsername);
        if (host != null) { host.spectator = true; host.teamNumber = 0; host.ready = true; }
    }

    /** A disconnected student still counts this long (brief Wi-Fi drops must not change the demon rhythm). */
    private static final long DEMON_OFFLINE_GRACE_MS = 15000L;

    private void syncDemonPlayersLocked(RoomState room, long now) {
        if (!MODE_DEMON_DEFENSE.equals(room.settings.mode) || room.demonDefense == null) { return; }
        Map<String, Integer> teams = new LinkedHashMap<String, Integer>();
        Map<String, Integer> streaks = new LinkedHashMap<String, Integer>();
        Set<String> active = new LinkedHashSet<String>();
        for (PlayerState player : room.players.values()) {
            if (!player.spectator && player.teamNumber > 0) {
                teams.put(player.username, player.teamNumber);
                streaks.put(player.username, player.streak);
                if (player.connected) {
                    room.demonOfflineSince.remove(player.username);
                    active.add(player.username);
                } else {
                    Long since = room.demonOfflineSince.get(player.username);
                    if (since == null) { since = now; room.demonOfflineSince.put(player.username, since); }
                    if (now - since < DEMON_OFFLINE_GRACE_MS) { active.add(player.username); }
                }
            }
        }
        room.demonOfflineSince.keySet().retainAll(teams.keySet());
        // Spawns and lane targets follow active players; only an empty roster eliminates a team.
        room.demonDefense.syncPlayers(teams, active, streaks, demonGameTime(room, now));
        if (PLAYING.equals(room.status) && room.demonDefense.isFinished()) { finishMatchLocked(room); }
    }

    private int nextLivingDemonTeamLocked(RoomState room) {
        int selected = 0, smallest = Integer.MAX_VALUE;
        for (int number = 1; number <= room.settings.teamCount; number++) {
            if (room.demonDefense == null || room.demonDefense.isEliminated(number)) { continue; }
            int count = 0;
            for (PlayerState player : room.players.values()) {
                if (!player.spectator && player.teamNumber == number) { count++; }
            }
            if (count < smallest) { selected = number; smallest = count; }
        }
        if (selected == 0) { throw new BattleOnlineException(HttpStatus.CONFLICT, "Không còn đội đang thi đấu để tham gia."); }
        return selected;
    }

    private void requireLivingDemonPlayerLocked(RoomState room, PlayerState player) {
        if (MODE_DEMON_DEFENSE.equals(room.settings.mode) &&
                (room.demonDefense == null || room.demonDefense.isEliminated(player.teamNumber))) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Đội bạn đã bị loại. Hãy theo dõi trận đấu trên màn hình host.");
        }
    }

    private void useRottenEggLocked(RoomState room, PlayerState actor, String targetUsername) {
        if (!MODE_LUM_NGAY.equals(room.settings.mode) || room.giftDrop == null || room.videoSynchronized) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Chỉ ném trứng thối khi đang chơi LỤM NGAY.");
        }
        long now = System.currentTimeMillis();
        PlayerState target = room.players.get(targetUsername);
        if (target != null && room.giftDrop.skillImmunityEndsAt(target.username) > now) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Người chơi này đang được bảo vệ bởi Ngọc Rồng.");
        }
        if (!isSkillTargetEligibleLocked(room, actor, target, SKILL_ROTTEN_EGG_THROW)) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Hãy chọn một đối thủ đang online và có thể nhận skill.");
        }
        ensureRottenEggTargetsLocked(room, actor);
        if (room.giftDrop.rottenEggCount(actor.username) < GiftDropGame.ROTTEN_EGG_THROW_COST) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn cần đủ 3 trứng thối để ném.");
        }
        if (!actor.rottenEggTargetUsernames.contains(targetUsername)) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Hãy chọn một trong 4 mục tiêu được random trong modal.");
        }
        if (!room.giftDrop.throwRottenEgg(actor.username, target.username)) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn cần đủ 3 trứng thối để ném.");
        }
        actor.rottenEggTargetUsernames.clear();
        addSkillEventLocked(room, SKILL_ROTTEN_EGG_THROW, actor, target, 0D, now);
    }

    private void useUnfreezeLocked(RoomState room, PlayerState actor, String targetUsername) {
        long now = System.currentTimeMillis();
        PlayerState target = room.players.get(targetUsername);
        if (actor.unfreezeCharges < 1 || actor.frozenUntil > now) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Bạn chưa có GIẢI BĂNG hoặc đang bị đóng băng.");
        }
        if (!isSkillTargetEligibleLocked(room, actor, target, SKILL_UNFREEZE)) {
            throw new BattleOnlineException(HttpStatus.BAD_REQUEST, "Hãy chọn một đồng đội online đang bị đóng băng.");
        }
        target.frozenUntil = 0L;
        actor.unfreezeCharges--;
        addSkillEventLocked(room, SKILL_UNFREEZE, actor, target, 0D, now);
    }

    private void advanceDemonDefenseLocked(RoomState room, long now) {
        if (!PLAYING.equals(room.status) || !MODE_DEMON_DEFENSE.equals(room.settings.mode) || room.demonDefense == null) { return; }
        room.demonDefense.advance(demonGameTime(room, Math.min(now, room.matchEndsAt)));
        for (PlayerState player : room.players.values()) {
            if (!player.spectator && room.demonDefense.isEliminated(player.teamNumber)) {
                player.currentQuestion = null;
                player.currentSkillType = null;
                player.pendingSkillType = null;
                player.pendingSkillTargetUsernames.clear();
            }
        }
        if (room.demonDefense.isFinished()) { finishMatchLocked(room); }
        else { finishMatchAfterGraceLocked(room, now); }
    }

    private long demonGameTime(RoomState room, long now) {
        if (!room.videoSynchronized || room.demonDefense == null) { return now; }
        return (room.videoDemonPausedAt > 0L ? room.videoDemonPausedAt : now) - room.videoDemonPauseMillis;
    }

    private void setVideoDemonPausedLocked(RoomState room, boolean paused) {
        if (room.demonDefense == null) { return; }
        long now = System.currentTimeMillis();
        if (paused && room.videoDemonPausedAt == 0L) {
            room.demonDefense.advance(demonGameTime(room, now));
            room.videoDemonPausedAt = now;
        } else if (!paused && room.videoDemonPausedAt > 0L) {
            room.videoDemonPauseMillis += now - room.videoDemonPausedAt;
            room.videoDemonPausedAt = 0L;
        }
    }

    private void scheduleDemonTick(final RoomState room) {
        final DemonDefenseGame game = room.demonDefense;
        ScheduledFuture<?> future = scheduler.scheduleAtFixedRate(new Runnable() {
            public void run() {
                try {
                    boolean broadcastSummary;
                    synchronized (room) {
                        if (!PLAYING.equals(room.status) || room.demonDefense != game || rooms.get(room.code) != room) { return; }
                        long now = System.currentTimeMillis();
                        // Re-check who is present every tick so the offline grace period expires on time.
                        syncDemonPlayersLocked(room, now);
                        advanceDemonDefenseLocked(room, now);
                        String after = demonWarningKey(game.snapshot(demonGameTime(room, now), false));
                        broadcastSummary = !PLAYING.equals(room.status) || !after.equals(room.lastDemonWarningKey) ||
                                now - room.lastDemonSummaryAt >= 1000L;
                        room.lastDemonWarningKey = after;
                        if (broadcastSummary) { room.lastDemonSummaryAt = now; }
                    }
                    if (broadcastSummary) { broadcastGeneric(room); } else { broadcastDemonArena(room); }
                } catch (Exception error) { LOG.error("Demon defense tick failed for {}", room.code, error); }
            }
        }, 500L, 500L, TimeUnit.MILLISECONDS);
        demonTimers.put(room.code, future);
    }

    private String demonWarningKey(DemonDefenseGame.Snapshot snapshot) {
        StringBuilder key = new StringBuilder(snapshot.phase);
        for (DemonDefenseGame.Team team : snapshot.teams) { key.append(':').append(team.number).append(team.danger).append(team.eliminatedAt); }
        return key.toString();
    }

    private void broadcastDemonArena(RoomState room) {
        DemonDefenseGame.Snapshot arena;
        Map<Integer, DemonDefenseGame.Snapshot> lanes = new LinkedHashMap<Integer, DemonDefenseGame.Snapshot>();
        synchronized (room) {
            if (!MODE_DEMON_DEFENSE.equals(room.settings.mode) || room.demonDefense == null) { return; }
            long at = demonGameTime(room, System.currentTimeMillis());
            arena = room.demonDefense.snapshot(at, true);
            // Students draw their own lane's demons faintly behind the question: one small feed per team,
            // with demon positions only for that lane and no shot animations.
            for (DemonDefenseGame.Team team : arena.teams) {
                lanes.put(team.number, room.demonDefense.snapshot(at, false, team.number));
            }
        }
        // Only the host UI subscribes to this full animation feed.
        messagingTemplate.convertAndSend("/topic/battle-online/room/" + room.code + "/arena", arena);
        for (Map.Entry<Integer, DemonDefenseGame.Snapshot> lane : lanes.entrySet()) {
            messagingTemplate.convertAndSend("/topic/battle-online/room/" + room.code + "/arena/lane/" + lane.getKey(), lane.getValue());
        }
    }

    private long matchAutoSubmitGraceLocked(RoomState room) {
        return !room.giftOpening && !room.videoSynchronized && isComprehensiveRoom(room) ? AUTO_SUBMIT_GRACE_MS : 0L;
    }

    private void finishMatchAfterGraceLocked(RoomState room, long now) {
        if (now - room.matchEndsAt >= matchAutoSubmitGraceLocked(room)) { finishMatchLocked(room); }
    }

    private void scheduleMatchFinish(
            RoomState room,
            final long matchEndsAt) {
        final String roomCode = room.code;
        cancelMatchTimer(roomCode);

        long delay =
                Math.max(
                    20L,
                    matchEndsAt -
                    System.currentTimeMillis() +
                    matchAutoSubmitGraceLocked(room) +
                    50L
                );

        ScheduledFuture<?> future =
                scheduler.schedule(
                    new Runnable() {
                        @Override
                        public void run() {
                            finishCountdownByTimer(
                                    roomCode,
                                    matchEndsAt
                            );
                        }
                    },
                    delay,
                    TimeUnit.MILLISECONDS
                );

        matchTimers.put(
                normalizeRoomCode(roomCode),
                future
        );
    }


    private void finishCountdownByTimer(
            String roomCode,
            long expectedEndsAt) {

        RoomState room =
                rooms.get(
                    normalizeRoomCode(roomCode)
                );

        if (room == null) {
            return;
        }

        synchronized (room) {
            if (
                !PLAYING.equals(room.status) ||
                !isCountdownLikeMode(room.settings.mode) ||
                room.matchEndsAt != expectedEndsAt
            ) {
                return;
            }

            finishMatchLocked(room);
        }

        broadcastGeneric(room);
    }


    private boolean hasOutstandingGiftCreditsLocked(RoomState room) {
        for (PlayerState player : room.players.values()) {
            if (!player.spectator && player.giftCredits > 0) { return true; }
        }
        return false;
    }

    private boolean hasOutstandingGiftActionsLocked(RoomState room) {
        return hasOutstandingGiftCreditsLocked(room) || room.players.values().stream().anyMatch(player ->
                !player.spectator && SKILL_REDISTRIBUTE_SCORE.equals(player.pendingSkillType));
    }

    private void requireGiftOpeningLocked(RoomState room) {
        if (!MODE_LUM_NGAY.equals(room.settings.mode) || !room.giftOpening) {
            throw new BattleOnlineException(HttpStatus.CONFLICT, "Vòng bóc trứng chưa bắt đầu.");
        }
    }

    private int findMistakesEggMinimum(int rank) {
        switch (rank) {
            case 1: return 40;
            case 2: return 30;
            case 3: return 10;
            default: return 0;
        }
    }

    private List<String> enabledEggSkillsLocked(RoomState room) {
        List<String> enabled = new ArrayList<>();
        for (String type : GiftDropGame.SKILL_TYPES) {
            if (isSkillEnabledLocked(room, type)) { enabled.add(type); }
        }
        return enabled;
    }

    private void startGiftOpeningLocked(RoomState room) {
        room.giftOpening = true;
        room.giftOpeningEndsAt = System.currentTimeMillis() + 180000L;
        room.matchEndsAt = room.giftOpeningEndsAt;
        room.questionEndsAt = 0L;
        room.questionTimerPaused = false;
        room.questionTimerRemainingMillis = 0L;
        room.videoPhase = null;
        room.videoRevision++;
        cancelClassicTimer(room.code);
        cancelGuessRevealTimer(room.code);
        cancelMatchTimer(room.code);

        Map<String, Integer> credits = new LinkedHashMap<String, Integer>();
        Map<String, Integer> minimumPoints = new LinkedHashMap<>();
        for (PlayerState player : room.players.values()) {
            player.currentQuestion = null;
            player.currentSkillType = null;
            if (!SKILL_REDISTRIBUTE_SCORE.equals(player.pendingSkillType)) { player.pendingSkillType = null; }
            player.pendingSkillTargetUsernames.clear();
            player.frozenUntil = 0L;
            player.invertedUntil = 0L;
            player.burningUntil = 0L;
            player.wrongAnswerPenaltyUntil = 0L;
            if (!player.spectator) {
                if (room.findMistakesQuestion != null) {
                    player.giftCredits = 1;
                    player.giftCreditVersion++;
                    minimumPoints.put(player.username, findMistakesEggMinimum(player.findMistakesRank));
                }
                credits.put(player.username, player.giftCredits);
            }
        }
        GiftDropGame previousGiftDrop = room.giftDrop;
        List<String> eggSkills = isSkillEnabledLocked(room, SKILL_REDISTRIBUTE_SCORE)
                ? enabledEggSkillsLocked(room) : Collections.emptyList();
        room.giftDrop = new GiftDropGame(room.settings.giftBasePoints, random, eggSkills);
        room.giftDrop.inheritDragonBallCollections(previousGiftDrop);
        room.giftLightning = new GiftLightningGame(System.currentTimeMillis(), room.giftOpeningEndsAt, random);
        room.giftDrop.prepareFinalPools(credits, minimumPoints);
        if (hasOutstandingGiftActionsLocked(room)) { scheduleMatchFinish(room, room.giftOpeningEndsAt); }
    }

    private void finishMatchLocked(
            RoomState room) {

        /* Duplicate finish callbacks must not extend the results lifetime. */
        if (!PLAYING.equals(room.status)) {
            return;
        }

        if (MODE_LUM_NGAY.equals(room.settings.mode) && !room.giftOpening) {
            startGiftOpeningLocked(room);
            if (hasOutstandingGiftActionsLocked(room)) { return; }
        }

        completeMatchLocked(room);
    }

    private void completeMatchLocked(RoomState room) {
        if (!PLAYING.equals(room.status)) { return; }

        if (MODE_CLASSIC.equals(room.settings.mode) || MODE_GUESS_WORD.equals(room.settings.mode)) {
            recordUnansweredClassicPlayersLocked(room);
        }

        room.status = FINISHED;
        if (room.giftLightning != null) { room.giftLightning.stop(); }
        room.giftOpening = false;
        if (room.videoSynchronized) { room.videoPhase = null; room.videoRevision++; }
        if (room.demonDefense != null) {
            room.demonDefense.stop(demonGameTime(room, Math.min(System.currentTimeMillis(), room.matchEndsAt)));
        }
        room.questionEndsAt = 0L;
        room.questionTimerPaused = false;
        room.questionTimerRemainingMillis = 0L;
        room.matchEndsAt = 0L;
        room.giftOpeningEndsAt = 0L;
        room.guessReviewEndsAt = 0L;

        cancelClassicTimer(room.code);
        cancelGuessRevealTimer(room.code);
        cancelMatchTimer(room.code);

        cancelPasswordGuessTimersLocked(room);
        for (PlayerState player : room.players.values()) {
            player.currentQuestion = null;
            player.currentSkillType = null;
            player.pendingSkillType = null;
            player.pendingRedistributionEggId = null;
            player.pendingSkillTargetUsernames.clear();
            player.passwordSelectionRequired = false;
            player.passwordOptions.clear();
            player.pendingPasswordGuessTargetUsername = null;
            player.pendingPasswordGuessCorrectKey = null;
            player.passwordGuessOptions.clear();
            player.passwordGuessEndsAt = 0L;
            player.frozenUntil = 0L;
            player.invertedUntil = 0L;
            player.burningUntil = 0L;
        }

        saveBattleResultsLocked(room);
        scheduleFinishedExpiration(room);
    }


    private void saveBattleResultsLocked(RoomState room) {
        if (room == null || room.battleResultsSaved) { return; }

        // Timer callbacks have no request transaction. Keep the user managed
        // through persist because TestResult cascades persistence to its user.
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        boolean allSaved = true;
        for (PlayerState player : room.players.values()) {
            if (player == null || player.spectator || player.userId == null) { continue; }
            try {
                Integer experienceLevel = transaction.execute(status -> {
                    String attemptKey = UUID.nameUUIDFromBytes(
                            ("BATTLE:" + room.battleAttemptId + ":" + player.username)
                                    .getBytes(StandardCharsets.UTF_8)
                    ).toString().replace("-", "");

                    if (testResultRepository.findAttempt(player.userId, attemptKey, 5) != null) {
                        return null;
                    }

                    User user = userRepository.findById(player.userId);
                    if (user == null) {
                        throw new IllegalStateException("Battle result user not found: " + player.userId);
                    }

                    TestResult result = new TestResult();
                    result.setClientAttemptKey(attemptKey);
                    result.setResultStatus("BATTLE");
                    result.setTestType(5);
                    result.setUser(user);
                    result.setTestTakerName(displayName(player));
                    result.setTestName(battleResultName(room));
                    result.setTestTime(
                            "MODE: " + safe(room.settings.mode) +
                            " | SCORE: " + formatScore(player.score) +
                            " | CORRECT: " + player.correctCount +
                            " | INCORRECT: " + player.wrongCount
                    );
                    int awardedWords = Math.max(0, player.correctCount);
                    result.setNumberOfWords(awardedWords);
                    result.setVocabularyExperienceAwardedWords(awardedWords);
                    result.setTestTakerPerformance(buildBattleWrongWordsHtml(room, player));
                    result.setCreateDate(LocalDateTime.now());
                    result.setCreatedBy(player.username);

                    for (Long topicId : new LinkedHashSet<Long>(room.settings.topicIds)) {
                        Topic topic = topicId == null ? null : topicRepository.findOne(topicId);
                        if (topic != null) { result.getTopics().add(topic); }
                    }

                    // Award correct answers, independently of score, in the result transaction.
                    if (awardedWords > 0) {
                        user.addDailyVocabularyWords(awardedWords);
                        userRepository.save(user);
                    }
                    testResultRepository.saveAndFlush(result);
                    return user.getVocabularyExperienceLevel();
                });
                if (experienceLevel != null) { player.vocabularyExperienceLevel = experienceLevel; }
            } catch (RuntimeException saveError) {
                allSaved = false;
                LOG.error("Failed to save battle result for room " + room.code
                        + ", user " + player.userId, saveError);
            }
        }
        room.battleResultsSaved = allSaved;
    }


    private String battleResultName(RoomState room) {
        String mode = MODE_GUESS_WORD.equals(room.settings.mode)
                ? "GUESS THE WORD"
                : safe(room.settings.mode).replace('_', ' ');
        String topics = room.settings.topicNames == null || room.settings.topicNames.isEmpty()
                ? "Battle Online"
                : joinText(room.settings.topicNames, " — ");
        return mode + " · " + topics;
    }


    private String buildBattleWrongWordsHtml(RoomState room, PlayerState player) {
        StringBuilder html = new StringBuilder();
        html.append("<div style=\"font-family:Arial,sans-serif;color:#172554\">")
            .append("<div style=\"padding:18px 20px;border-radius:16px;background:linear-gradient(135deg,#6d5dfc,#168fc6);color:#fff;margin-bottom:14px\">")
            .append("<div style=\"font-size:12px;font-weight:800;letter-spacing:.7px\">BATTLE ONLINE · ")
            .append(escapeHtml(room.settings.mode)).append("</div>")
            .append("<div style=\"font-size:22px;font-weight:900;margin-top:4px\">Các từ cần ôn lại</div>")
            .append("<div style=\"margin-top:6px\">Điểm: ").append(escapeHtml(formatScore(player.score)))
            .append(" · Đúng: ").append(player.correctCount)
            .append(" · Sai: ").append(player.wrongCount).append("</div></div>");

        if (player.wrongWords.isEmpty()) {
            html.append("<div style=\"padding:18px;border:1px solid #bbf7d0;border-radius:14px;background:#f0fdf4;color:#166534;font-weight:800\">🎉 Không có từ sai trong trận này.</div>");
        } else {
            int index = 0;
            for (WrongWordState wrong : player.wrongWords.values()) {
                String background = index++ % 2 == 0 ? "#f5f3ff" : "#ecfeff";
                html.append("<div style=\"margin:10px 0;padding:14px 16px;border:1px solid #d8d7ff;border-radius:14px;background:")
                    .append(background).append("\">")
                    .append("<div style=\"font-size:18px;font-weight:900;color:#4f46e5\">")
                    .append(escapeHtml(wrong.word)).append("</div>")
                    .append("<div style=\"margin-top:5px;color:#0f766e\"><b>Nghĩa/đáp án đúng:</b> ")
                    .append(escapeHtml(wrong.meaning)).append("</div>")
                    .append("<div style=\"margin-top:4px;color:#be123c\"><b>Đã trả lời:</b> ")
                    .append(escapeHtml(wrong.selectedAnswer)).append("</div></div>");
            }
        }
        return html.append("</div>").toString();
    }


    private String joinText(List<String> values, String separator) {
        StringBuilder result = new StringBuilder();
        for (String value : values) {
            if (isBlank(value)) { continue; }
            if (result.length() > 0) { result.append(separator); }
            result.append(clean(value));
        }
        return result.toString();
    }


    private String escapeHtml(String value) {
        return safe(value).replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }


    /* =========================================================
       SERVER-SIDE LAZY PRELOAD
       ========================================================= */

    private void resetTopicPreloadLocked(RoomState room) {
        cancelPreloadTimer(room.code);
        room.preloadGeneration += 1L;
        room.rawQuestions.clear();
        room.preparedQuestions.clear();
        room.classicQuestions.clear();
        room.countdownQuestionIds.clear();
        room.classicQuestionIndex = -1;
        room.nextPreloadPage = 1;
        room.totalLessonWords = 0;
        room.exerciseQuestionPlan = null;
        room.vocabularyQuestionIds = null;
        room.loadingQuestions = false;
        room.allQuestionsLoaded = false;
        room.preloadError = false;
        room.preloadErrorMessage = null;
        room.preloadRetryCount = 0;
    }

    private void schedulePreload(final String roomCode, long delayMillis) {
        final String code = normalizeRoomCode(roomCode);
        final RoomState scheduledRoom = rooms.get(code);
        if (scheduledRoom == null) { return; }
        synchronized (scheduledRoom) {
            if (rooms.get(code) != scheduledRoom || scheduledRoom.adminTerminated ||
                    FINISHED.equals(scheduledRoom.status) || EXPIRED.equals(scheduledRoom.status)) { return; }
            final long expectedGeneration = scheduledRoom.preloadGeneration;
            ScheduledFuture<?> existing = preloadTimers.get(code);
            if (existing != null && !existing.isDone()) { return; }
            ScheduledFuture<?> future = scheduler.schedule(new Runnable() {
                @Override public void run() { loadNextPreloadBatch(scheduledRoom, expectedGeneration); }
            }, Math.max(0L, delayMillis), TimeUnit.MILLISECONDS);
            preloadTimers.put(code, future);
        }
    }

    private void loadNextPreloadBatch(RoomState room, long expectedGeneration) {
        String code = room.code;

        int pageIndex;
        Long ownerUserId;
        List<Long> topicIds;
        List<Long> vocabularyIds;
        BattleExercisePreload.Plan exercisePlan;

        synchronized (room) {
            if (rooms.get(code) != room || room.preloadGeneration != expectedGeneration) {
                return;
            }

            if (room.allQuestionsLoaded || FINISHED.equals(room.status) || EXPIRED.equals(room.status)) {
                room.loadingQuestions = false;
                preloadTimers.remove(code);
                return;
            }

            if (room.loadingQuestions) {
                return;
            }

            room.loadingQuestions = true;
            room.preloadError = false;
            room.preloadErrorMessage = null;

            exercisePlan = room.exerciseQuestionPlan;
            vocabularyIds = room.vocabularyQuestionIds;
            pageIndex = room.nextPreloadPage;
            ownerUserId = room.ownerUserId;
            topicIds =
                    new ArrayList<Long>(
                        room.settings.topicIds
                    );
        }

        List<QuestionForGamesDto> vocabularyCards = null;
        int endOfBatch = 0;
        List<BattleExerciseQuestions.Turn> exerciseTurns = null;
        Exception loadException = null;

        try {
            if (exercisePlan != null) {
                exerciseTurns = exercisePreload.loadBatch(exercisePlan, (pageIndex - 1) * PRELOAD_BATCH_SIZE, PRELOAD_BATCH_SIZE);
            } else {
                if (vocabularyIds == null) { vocabularyIds = vocabularyPreload.plan(ownerUserId, topicIds); }
                int offset = (pageIndex - 1) * PRELOAD_BATCH_SIZE;
                endOfBatch = Math.min(offset + PRELOAD_BATCH_SIZE, vocabularyIds.size());
                vocabularyCards = vocabularyPreload.loadBatch(ownerUserId, vocabularyIds.subList(offset, endOfBatch));
            }
        } catch (Exception exception) {
            loadException = exception;
        }

        boolean scheduleNext = false;
        long nextDelay =
                PRELOAD_BATCH_DELAY_MS;

        synchronized (room) {
            if (rooms.get(code) != room || room.preloadGeneration != expectedGeneration) {
                return;
            }

            room.loadingQuestions = false;
            if (exercisePlan == null && vocabularyIds != null) { room.vocabularyQuestionIds = vocabularyIds; }

            if (loadException != null) {
                room.preloadRetryCount += 1;
                boolean invalidExercise = exercisePlan != null && loadException instanceof BattleOnlineException;
                if (!invalidExercise && room.preloadRetryCount <= PRELOAD_MAX_RETRY) {
                    scheduleNext = true;
                    nextDelay = 700L * room.preloadRetryCount;
                } else {
                    room.preloadError = true;
                    room.preloadErrorMessage = invalidExercise ? loadException.getMessage()
                            : "Chưa tải được câu hỏi. Bấm Lưu mode để tải lại.";
                    if (!invalidExercise) { LOG.warn("Could not preload Battle questions for room {}", code, loadException); }
                }
            } else if (exercisePlan != null) {
                room.preloadRetryCount = 0;
                appendExerciseTurnsLocked(room, exerciseTurns);
                room.nextPreloadPage += 1;
                room.allQuestionsLoaded = room.preparedQuestions.size() == room.totalLessonWords;
                scheduleNext = !room.allQuestionsLoaded;
                if (room.allQuestionsLoaded) { room.exerciseQuestionPlan = null; }
            } else {
                room.preloadRetryCount = 0;

                room.totalLessonWords = vocabularyIds.size();
                List<Long> newIds = appendRawQuestionsLocked(room, vocabularyCards);
                List<Long> preparedNewIds = prepareQuestionBatchLocked(room, newIds);
                appendNewWordsToCountdownPlayersLocked(room, preparedNewIds);
                room.nextPreloadPage += 1;

                room.allQuestionsLoaded = endOfBatch == vocabularyIds.size();
                if (room.allQuestionsLoaded) {
                    room.vocabularyQuestionIds = null;
                    room.totalLessonWords = room.rawQuestions.size();
                    prepareMissingQuestionsLocked(room);
                } else {
                    scheduleNext = true;
                }
            }
            preloadTimers.remove(code);
            if (scheduleNext) {
                schedulePreload(room.code, nextDelay);
            }
        }

        broadcastGeneric(room);
    }


    private List<Long> appendRawQuestionsLocked(
            RoomState room,
            List<QuestionForGamesDto> content) {

        List<Long> newIds =
                new ArrayList<Long>();

        for (QuestionForGamesDto question : content) {
            if (
                question == null ||
                question.getId() == null ||
                isBlank(question.getQuestion()) ||
                isBlank(question.getMotherTongue())
            ) {
                continue;
            }

            if (
                room.rawQuestions.containsKey(
                    question.getId()
                )
            ) {
                continue;
            }

            room.rawQuestions.put(
                    question.getId(),
                    question
            );

            newIds.add(
                    question.getId()
            );
        }

        return newIds;
    }


    private List<Long> prepareQuestionBatchLocked(
            RoomState room,
            List<Long> ids) {

        List<Long> preparedIds =
                new ArrayList<Long>();

        if (ids.isEmpty()) { return preparedIds; }
        List<QuestionForGamesDto> source = new ArrayList<>(room.rawQuestions.values());
        for (Long id : ids) {
            QuestionForGamesDto parent =
                    room.rawQuestions.get(id);

            QuestionState question =
                    buildQuestion(
                        parent,
                        source
                    );

            if (question == null) {
                continue;
            }

            room.preparedQuestions.put(
                    id,
                    question
            );

            preparedIds.add(id);
        }

        return preparedIds;
    }


    private void prepareMissingQuestionsLocked(
            RoomState room) {
        if (room.rawQuestions.size() == room.preparedQuestions.size()) { return; }
        List<QuestionForGamesDto> source = new ArrayList<>(room.rawQuestions.values());
        for (
            Map.Entry<Long, QuestionForGamesDto> entry :
                room.rawQuestions.entrySet()
        ) {
            if (
                room.preparedQuestions
                    .containsKey(entry.getKey())
            ) {
                continue;
            }

            QuestionState question =
                    buildQuestion(
                        entry.getValue(),
                        source
                    );

            if (question != null) {
                room.preparedQuestions.put(
                        entry.getKey(),
                        question
                );
            }
        }
    }


    private QuestionState copyQuestionState(
            QuestionState source) {

        if (source == null) {
            return null;
        }

        QuestionState result =
                new QuestionState();

        result.exercise = source.exercise;
        result.id = source.id;
        result.question = source.question;
        result.pronounce = source.pronounce;
        result.meaning = source.meaning;
        result.correctText = source.correctText;
        result.maskedWord = source.maskedWord;
        result.level = source.level;
        result.correctKey = source.correctKey;
        result.sequence = source.sequence;

        for (OptionState sourceOption : source.options) {
            OptionState option =
                    new OptionState();

            option.key = sourceOption.key;
            option.text = sourceOption.text;

            result.options.add(option);
        }

        return result;
    }


    private int countConnectedPlayersLocked(
            RoomState room) {

        int count = 0;

        for (PlayerState player : room.players.values()) {
            if (player.connected && !player.spectator) {
                count += 1;
            }
        }

        return count;
    }


    private boolean isCurrentQuestionUsedByOtherPlayerLocked(
            RoomState room,
            PlayerState currentPlayer,
            Long questionId) {

        for (PlayerState player : room.players.values()) {
            if (
                player == currentPlayer ||
                player.spectator ||
                !player.connected ||
                player.currentQuestion == null
            ) {
                continue;
            }

            if (
                questionId.equals(
                    player.currentQuestion.id
                )
            ) {
                return true;
            }
        }

        return false;
    }


    /* =========================================================
       FAST QUESTION BUILDER
       Không filter/shuffle cả 1000 từ cho từng câu.
       ========================================================= */

    private QuestionState buildQuestion(
            QuestionForGamesDto parent,
            List<QuestionForGamesDto> source) {

        if (
            parent == null ||
            parent.getId() == null ||
            isBlank(parent.getQuestion()) ||
            isBlank(parent.getMotherTongue()) ||
            source.size() < 4
        ) {
            return null;
        }

        String correctText =
                clean(parent.getMotherTongue());

        Map<String, String> uniqueAnswers =
                new LinkedHashMap<String, String>();

        uniqueAnswers.put(
                normalizeText(correctText),
                correctText
        );

        int attempts = 0;
        int maxAttempts =
                Math.max(
                    30,
                    source.size() * 2
                );

        while (
            uniqueAnswers.size() < 4 &&
            attempts < maxAttempts
        ) {
            attempts += 1;

            QuestionForGamesDto candidate =
                    source.get(
                        random.nextInt(
                            source.size()
                        )
                    );

            if (
                candidate == null ||
                candidate.getId() == null ||
                candidate.getId()
                    .equals(parent.getId()) ||
                isBlank(
                    candidate.getMotherTongue()
                )
            ) {
                continue;
            }

            String text =
                    clean(
                        candidate.getMotherTongue()
                    );

            uniqueAnswers.put(
                    normalizeText(text),
                    text
            );
        }

        if (uniqueAnswers.size() < 4) {
            for (QuestionForGamesDto candidate : source) {
                if (uniqueAnswers.size() >= 4) {
                    break;
                }

                if (
                    candidate == null ||
                    candidate.getId() == null ||
                    candidate.getId()
                        .equals(parent.getId()) ||
                    isBlank(
                        candidate.getMotherTongue()
                    )
                ) {
                    continue;
                }

                String text =
                        clean(
                            candidate.getMotherTongue()
                        );

                uniqueAnswers.put(
                        normalizeText(text),
                        text
                );
            }
        }

        if (uniqueAnswers.size() < 4) {
            return null;
        }

        List<String> choices =
                new ArrayList<String>(
                    uniqueAnswers.values()
                );

        /*
         * uniqueAnswers có thể >4 ở fallback tương lai.
         */
        while (choices.size() > 4) {
            choices.remove(
                    choices.size() - 1
            );
        }

        Collections.shuffle(
                choices,
                random
        );

        QuestionState question =
                new QuestionState();

        question.id = parent.getId();
        question.question = parent.getQuestion();
        question.pronounce = parent.getPronounce();
        question.meaning = correctText;
        question.correctText = clean(parent.getQuestion());
        question.level = normalizeGuessLevel(parent.getLevel());

        String[] keys =
                new String[] {
                    "A",
                    "B",
                    "C",
                    "D"
                };

        for (
            int index = 0;
            index < 4;
            index++
        ) {
            OptionState option =
                    new OptionState();

            option.key = keys[index];
            option.text = choices.get(index);

            question.options.add(option);

            if (
                normalizeText(option.text)
                    .equals(
                        normalizeText(correctText)
                    )
            ) {
                question.correctKey =
                        option.key;
            }
        }

        return question.correctKey != null
                ? question
                : null;
    }


    /* =========================================================
       SNAPSHOT / WEBSOCKET
       ========================================================= */

    private BattleOnlineRoomDto snapshot(
            RoomState room,
            String viewerUsername) {

        synchronized (room) {
            return snapshotLocked(
                    room,
                    viewerUsername
            );
        }
    }


    private BattleOnlineRoomDto snapshotLocked(
            RoomState room,
            String viewerUsername) {

        long snapshotTime = System.currentTimeMillis();
        for (PlayerState player : room.players.values()) { expirePasswordGuessLocked(room, player, snapshotTime); }
        BattleOnlineRoomDto dto =
                new BattleOnlineRoomDto();

        dto.setCode(room.code);
        dto.setStatus(room.status);
        dto.setAdminTerminated(room.adminTerminated);
        dto.setFinishedExpiresAt(room.finishedExpiresAt);
        dto.setHostUsername(
                room.hostUsername
        );

        BattleOnlineRoomSettingsDto roomSettingsDto =
                copySettings(room.settings);
        roomSettingsDto.setQuestionOwnerUserId(room.ownerUserId);
        if (isFindMistakesRace(room)) {
            roomSettingsDto.setFindMistakesTestIds(room.exerciseQuestionPlan.findMistakesTestIds());
            dto.setFindMistakesRace(true);
            PlayerState viewer = room.players.get(viewerUsername);
            if (viewer != null && !viewer.spectator) {
                dto.setFindMistakesRank(viewer.findMistakesRank);
                dto.setFindMistakesEggMinimum(findMistakesEggMinimum(viewer.findMistakesRank));
            }
            int finished = 0, players = 0;
            for (PlayerState player : room.players.values()) {
                if (!player.spectator) {
                    players++;
                    if (player.findMistakesRank > 0) { finished++; }
                }
            }
            dto.setFindMistakesFinished(finished);
            dto.setFindMistakesPlayers(players);
        }
        dto.setSettings(roomSettingsDto);
        if (room.giftDrop != null) {
            dto.setLumLuckyAppearance(room.lumLuckyAppearance);
            if (room.giftLightning != null) { dto.setGiftLightning(room.giftLightning.snapshot(System.currentTimeMillis())); }
            PlayerState viewer = room.players.get(viewerUsername);
            dto.setGiftDrop(viewer != null && !viewer.spectator ? room.giftDrop.snapshot(viewerUsername) : room.giftDrop.snapshot());
            if (viewer != null && !viewer.spectator) { dto.setGiftCredits(viewer.giftCredits); dto.setGiftCreditVersion(viewer.giftCreditVersion); }
        }

        dto.setServerTime(
                System.currentTimeMillis()
        );

        dto.setQuestionEndsAt(
                room.questionEndsAt
        );
        dto.setClassicAutoAdvance(room.classicAutoAdvance);
        boolean classicReview = PLAYING.equals(room.status) && (room.videoSynchronized || MODE_CLASSIC.equals(room.settings.mode)) && room.classicAnswerRevealed;
        if (room.videoSynchronized && room.hostUsername.equals(viewerUsername)) { dto.setVideoReview(copyVideoReview(room.videoReview)); }
        dto.setClassicAnswerRevealed(classicReview);
        if (classicReview) {
            QuestionState reviewed = currentClassicQuestionLocked(room);
            if (reviewed != null) {
                String answer = reviewed.exercise != null ? reviewed.exercise.correctSummary() : findAnswerText(reviewed, reviewed.correctKey);
                dto.setClassicCorrectAnswer(isBlank(answer) ? reviewed.correctText : answer);
            }
        }
        dto.setQuestionTimerPaused(room.questionTimerPaused);
        dto.setQuestionTimerRemainingMillis(room.questionTimerRemainingMillis);
        dto.setVideoSynchronized(room.videoSynchronized || (LOBBY.equals(room.status) && hasVideoQuestions(room)));
        dto.setVideoPhase(room.videoPhase);
        dto.setVideoPositionSeconds(room.videoPositionSeconds);
        dto.setVideoRevision(room.videoRevision);
        dto.setVideoQuestionRound(room.videoQuestionRound);
        dto.setDemonTimeOffsetMillis(room.videoSynchronized && room.demonDefense != null
                ? room.videoDemonPauseMillis + (room.videoDemonPausedAt > 0L ? System.currentTimeMillis() - room.videoDemonPausedAt : 0L) : 0L);

        dto.setGiftOpening(room.giftOpening);
        dto.setGiftOpeningEndsAt(room.giftOpeningEndsAt);
        dto.setMatchEndsAt(room.giftOpening ? room.giftOpeningEndsAt : (room.videoSynchronized ? 0L : room.matchEndsAt));
        if (MODE_DEMON_DEFENSE.equals(room.settings.mode) && room.demonDefense != null) {
            dto.setDemonDefense(room.demonDefense.snapshot(demonGameTime(room, snapshotTime),
                    room.hostUsername.equals(viewerUsername)));
            PlayerState viewer = room.players.get(viewerUsername);
            if (PLAYING.equals(room.status) && viewer != null && !viewer.spectator &&
                    !room.demonDefense.isEliminated(viewer.teamNumber)) {
                dto.setDemonBag(room.demonDefense.bagForPlayer(viewerUsername));
            }
        }

        if (MODE_ESCAPE_DUMB_DEMON.equals(room.settings.mode)) {
            room.dumbBallMaxDistance =
                    calculateDumbBallMaxDistance(room);
            room.dumbBallPosition = clamp(
                    room.dumbBallPosition,
                    -room.dumbBallMaxDistance,
                    room.dumbBallMaxDistance
            );

            dto.setDumbBallPosition(room.dumbBallPosition);
            dto.setDumbBallMaxDistance(room.dumbBallMaxDistance);
        }

        dto.setLoadingQuestions(
                room.loadingQuestions
        );

        dto.setAllQuestionsLoaded(
                room.allQuestionsLoaded
        );

        dto.setPreloadError(
                room.preloadError
        );
        dto.setPreloadErrorMessage(room.preloadErrorMessage);

        dto.setLoadedQuestionCount(
                isComprehensiveRoom(room) ? room.preparedQuestions.size() : room.rawQuestions.size()
        );

        dto.setTotalLessonWords(
                room.totalLessonWords
        );

        dto.setAvailableQuestionCount(
                availableLevelWordCountLocked(room)
        );

        dto.setQuestionsReady(
                (!isComprehensiveRoom(room) || room.allQuestionsLoaded)
                && (MODE_GUESS_WORD.equals(room.settings.mode)
                        ? !eligibleGuessQuestionsLocked(room).isEmpty()
                        : eligiblePreparedQuestionsLocked(room).size() >= minimumSourceQuestions(room))
        );

        dto.setLastGuessWord(room.lastGuessWord);
        dto.setLastGuessMeaning(room.lastGuessMeaning);
        dto.setLastGuessSequence(room.lastGuessSequence);
        dto.setLastGuessAnswers(
                new ArrayList<BattleOnlineGuessAnswerDto>(room.lastGuessAnswers)
        );
        dto.setGuessPhase(room.guessPhase);
        dto.setGuessAnswerRevealed(room.guessAnswerRevealed);
        dto.setGuessReviewEndsAt(room.guessReviewEndsAt);

        PlayerState redistributionViewer = viewerUsername == null ? null : room.players.get(viewerUsername);
        if (PLAYING.equals(room.status) && redistributionViewer != null && !redistributionViewer.spectator
                && SKILL_REDISTRIBUTE_SCORE.equals(redistributionViewer.pendingSkillType)) {
            dto.setPendingSkillType(SKILL_REDISTRIBUTE_SCORE);
            dto.setRedistributionChoice(redistributionChoiceLocked(room, redistributionViewer.pendingRedistributionEggId));
        }

        dto.setRecentEvents(
                new ArrayList<BattleOnlineEventDto>(
                    room.recentEvents
                )
        );

        if (
            PLAYING.equals(room.status) && !room.giftOpening &&
            (room.videoSynchronized || MODE_CLASSIC.equals(room.settings.mode) ||
             MODE_GUESS_WORD.equals(room.settings.mode))
        ) {
            QuestionState question =
                    currentClassicQuestionLocked(
                        room
                    );

            if (question != null) {
                if (MODE_GUESS_WORD.equals(room.settings.mode) && question.exercise == null) {
                    question.maskedWord = maskedGuessWord(
                            question.correctText,
                            room.revealedGuessIndices
                    );
                }
                long sequence =
                        room.classicQuestionIndex +
                        1L;

                dto.setCurrentQuestion(
                        toPublicQuestion(
                            question,
                            sequence,
                            room.classicQuestionIndex + 1,
                            room.classicQuestions.size(),
                            null
                        )
                );

                dto.setCurrentQuestionIndex(
                        room.classicQuestionIndex + 1
                );

                dto.setTotalQuestions(
                        room.classicQuestions.size()
                );
            }
        }

        if (PLAYING.equals(room.status) && room.findMistakesQuestion != null) {
            if (!room.giftOpening) {
                dto.setCurrentQuestion(toPublicQuestion(room.findMistakesQuestion, 1L, 1, 1, null));
                dto.setCurrentQuestionIndex(1);
            }
            dto.setTotalQuestions(1);
        } else if (PLAYING.equals(room.status) && isCountdownLikeMode(room.settings.mode)) {
            /*
             * Chỉ REST snapshot dành cho viewer mới có
             * câu cá nhân. WebSocket generic truyền null viewer.
             */
            if (viewerUsername != null) {
                PlayerState viewer =
                        room.players.get(
                            viewerUsername
                        );

                if (viewer != null && !viewer.spectator) {
                    ensurePendingSkillTargetsLocked(
                            room,
                            viewer
                    );

                    clearExpiredWrongAnswerPenaltyLocked(
                            viewer,
                            System.currentTimeMillis()
                    );

                    dto.setPendingSkillType(
                            viewer.pendingSkillType
                    );

                    dto.setPendingSkillTargetUsernames(
                            new ArrayList<String>(
                                viewer.pendingSkillTargetUsernames
                            )
                    );
                    ensureRottenEggTargetsLocked(room, viewer);
                    dto.setRottenEggTargetUsernames(new ArrayList<String>(viewer.rottenEggTargetUsernames));

                    if (viewer.wrongAnswerPenaltyUntil > 0L) {
                        dto.setWrongAnswerPenaltyUntil(
                                viewer.wrongAnswerPenaltyUntil
                        );
                        dto.setWrongAnswerQuestion(
                                viewer.wrongAnswerQuestion
                        );
                        dto.setWrongAnswerCorrectAnswer(
                                viewer.wrongAnswerCorrectAnswer
                        );
                        dto.setWrongAnswerSelectedAnswer(
                                viewer.wrongAnswerSelectedAnswer
                        );
                    }

                    if (MODE_MONEY_BEG.equals(room.settings.mode)) {
                        dto.setPasswordSelectionRequired(
                                viewer.passwordSelectionRequired
                        );

                        dto.setPasswordOptions(
                                toPasswordOptions(viewer.passwordOptions)
                        );

                        dto.setPasswordGuessEndsAt(viewer.passwordGuessEndsAt);
                        dto.setPendingPasswordGuessTargetUsername(
                                viewer.pendingPasswordGuessTargetUsername
                        );

                        PlayerState passwordTarget = room.players.get(
                                viewer.pendingPasswordGuessTargetUsername
                        );

                        dto.setPendingPasswordGuessTargetDisplayName(
                                passwordTarget != null
                                        ? displayName(passwordTarget)
                                        : null
                        );

                        dto.setPasswordGuessOptions(
                                toPasswordOptions(viewer.passwordGuessOptions)
                        );
                    }
                }

                if (
                    viewer != null &&
                    !viewer.spectator &&
                    viewer.currentQuestion != null
                ) {
                    BattleOnlineQuestionDto currentQuestion =
                            toPublicQuestion(
                                    viewer.currentQuestion,
                                    viewer.currentQuestionSequence,
                                    (int) viewer.currentQuestionSequence,
                                    displayTotal(room),
                                    viewer.currentSkillType
                            );
                    currentQuestion.setScoreMultiplier(
                            scoreMultiplierForCurrentQuestion(room, viewer)
                    );
                    dto.setCurrentQuestion(currentQuestion);

                    dto.setCurrentQuestionIndex(
                            (int) viewer.currentQuestionSequence
                    );
                }
            }

            dto.setTotalQuestions(
                    displayTotal(room)
            );
        }

        if (FINISHED.equals(room.status)) {
            dto.setTotalQuestions(
                    (MODE_CLASSIC.equals(room.settings.mode) ||
                     MODE_GUESS_WORD.equals(room.settings.mode))
                            ? room.classicQuestions.size()
                            : displayTotal(room)
            );
        }

        List<BattleOnlinePlayerDto> players =
                new ArrayList<BattleOnlinePlayerDto>();

        for (PlayerState state : room.players.values()) {
            BattleOnlinePlayerDto player =
                    new BattleOnlinePlayerDto();

            player.setUsername(
                    state.username
            );

            player.setDisplayName(
                    state.displayName
            );

            player.setRealName(
                    state.realName
            );

            player.setHost(
                    state.host
            );

            player.setSpectator(
                    state.spectator
            );

            player.setReady(
                    state.ready
            );

            player.setConnected(
                    state.connected
            );

            player.setScore(
                    state.score
            );

            player.setStreak(
                    state.streak
            );
            player.setUnfreezeCharges(state.unfreezeCharges);
            player.setDemonRescues(state.demonRescues);
            if (MODE_DEMON_DEFENSE.equals(room.settings.mode) && room.demonDefense != null && !state.spectator) {
                boolean carry = isDoubleActionPlayerLocked(room, state);
                player.setDemonBullets(room.demonDefense.bulletsForPlayer(state.username, state.streak,
                        demonGameTime(room, snapshotTime), carry));
                player.setDemonMinimumBullets(room.demonDefense.minimumBulletsForPlayer(state.username, carry));
                player.setDemonGunBoostUntil(room.demonDefense.gunBoostUntil(state.username));
            }
            player.setDemonEliminated(MODE_DEMON_DEFENSE.equals(room.settings.mode) &&
                    !state.spectator && room.demonDefense != null && room.demonDefense.isEliminated(state.teamNumber));

            player.setCorrectCount(
                    state.correctCount
            );

            player.setWrongCount(
                    state.wrongCount
            );

            player.setTeamNumber(
                    state.teamNumber
            );

            player.setVocabularyExperienceLevel(
                    state.vocabularyExperienceLevel
            );

            player.setSelectedPetKey(
                    effectiveSeasonalPetKey(state.selectedPetKey, state.allPetsUnlocked)
            );
            player.setAllPetsUnlocked(state.allPetsUnlocked);

            player.setUniqueWordsSeen(
                    state.uniqueWordIds.size()
            );

            player.setTotalLessonWords(
                    displayTotal(room)
            );

            player.setCollectedDragonBallCount(room.giftDrop != null ? room.giftDrop.collectedDragonBallCount(state.username) : 0);
            player.setSkillImmunityEndsAt(room.giftDrop != null ? room.giftDrop.skillImmunityEndsAt(state.username) : 0L);
            if (room.giftDrop != null && !state.spectator) {
                player.setRottenEggCount(room.giftDrop.rottenEggCount(state.username));
                player.setRottenEggSplat(room.giftDrop.rottenEggSplat(state.username));
            }
            player.setFrozenUntil(
                    state.frozenUntil
            );

            player.setInvertedUntil(
                    state.invertedUntil
            );

            player.setBurningUntil(
                    state.burningUntil
            );

            player.setAnsweredCurrentQuestion(
                    (room.videoSynchronized || MODE_CLASSIC.equals(room.settings.mode) ||
                     MODE_GUESS_WORD.equals(room.settings.mode)) &&
                    PLAYING.equals(
                        room.status
                    ) &&
                    state.answeredClassicIndex ==
                        room.classicQuestionIndex
            );

            players.add(player);
        }

        sortAndRankPlayers(players);

        dto.setPlayers(players);

        if (classicReview && !room.classicAutoAdvance && (!room.videoSynchronized || room.hostUsername.equals(viewerUsername))) {
            for (BattleOnlinePlayerDto player : players) {
                if (player.isSpectator()) { continue; }
                ClassicAnswerState answer = room.currentClassicAnswers.get(player.getUsername());
                dto.getClassicStudentAnswers().add(classicAnswerRow(player.getUsername(), player.getDisplayName(), answer));
            }
        }

        return dto;
    }


    private List<BattleOnlinePasswordOptionDto> toPasswordOptions(
            Map<String, String> source) {

        List<BattleOnlinePasswordOptionDto> result =
                new ArrayList<BattleOnlinePasswordOptionDto>();

        if (source == null) {
            return result;
        }

        for (Map.Entry<String, String> entry : source.entrySet()) {
            result.add(
                    new BattleOnlinePasswordOptionDto(
                            entry.getKey(),
                            entry.getValue()
                    )
            );
        }

        return result;
    }


    private BattleOnlineQuestionDto toPublicQuestion(
            QuestionState state,
            long sequence,
            int index,
            int total,
            String skillType) {

        BattleOnlineQuestionDto dto =
                new BattleOnlineQuestionDto();

        dto.setExercise(state.exercise == null ? null : state.exercise.content);
        dto.setId(state.id);
        dto.setQuestion(
                state.question
        );
        dto.setPronounce(
                state.pronounce
        );
        dto.setMeaning(state.meaning);
        dto.setMaskedWord(state.maskedWord);
        dto.setLevel(state.level);

        dto.setSequence(sequence);
        dto.setIndex(index);
        dto.setTotal(total);
        dto.setSkillType(skillType);

        List<BattleOnlineAnswerOptionDto> answers =
                new ArrayList<BattleOnlineAnswerOptionDto>();

        for (OptionState option : state.options) {
            answers.add(
                new BattleOnlineAnswerOptionDto(
                    option.key,
                    option.text
                )
            );
        }

        dto.setAnswers(
                answers
        );

        return dto;
    }


    private void broadcastGeneric(
            RoomState room) {

        if (room == null) {
            return;
        }

        BattleOnlineRoomDto dto;

        synchronized (room) {
            room.updatedAt = System.currentTimeMillis();
            dto = snapshotLocked(
                    room,
                    null
            );
        }

        messagingTemplate.convertAndSend(
                "/topic/battle-online/room/" +
                room.code,
                dto
        );
        broadcastDemonArena(room);
    }


    private void sortAndRankPlayers(
            List<BattleOnlinePlayerDto> players) {

        Collections.sort(
                players,
                new Comparator<BattleOnlinePlayerDto>() {
                    @Override
                    public int compare(
                            BattleOnlinePlayerDto left,
                            BattleOnlinePlayerDto right) {

                        if (
                            left.isSpectator() !=
                            right.isSpectator()
                        ) {
                            return left.isSpectator()
                                    ? 1
                                    : -1;
                        }

                        if (
                            left.isSpectator() &&
                            right.isSpectator()
                        ) {
                            return safe(
                                    left.getUsername()
                                ).compareToIgnoreCase(
                                    safe(
                                        right.getUsername()
                                    )
                                );
                        }

                        if (
                            left.getScore() !=
                            right.getScore()
                        ) {
                            return Double.compare(
                                    right.getScore(),
                                    left.getScore()
                            );
                        }

                        if (
                            left.getCorrectCount() !=
                            right.getCorrectCount()
                        ) {
                            return right.getCorrectCount() -
                                    left.getCorrectCount();
                        }

                        return safe(
                                left.getUsername()
                            ).compareToIgnoreCase(
                                safe(
                                    right.getUsername()
                                )
                            );
                    }
                }
        );

        int rank = 1;

        for (BattleOnlinePlayerDto player : players) {
            if (player.isSpectator()) {
                player.setRank(0);
            } else {
                player.setRank(rank);
                rank += 1;
            }
        }
    }


    /* =========================================================
       STATE / VALIDATION
       ========================================================= */

    private int normalizeWrongAnswerFreezeSeconds(int value) {
        if (value <= 0) {
            return DEFAULT_WRONG_ANSWER_FREEZE_SECONDS;
        }

        return clamp(
                value,
                MIN_WRONG_ANSWER_FREEZE_SECONDS,
                MAX_WRONG_ANSWER_FREEZE_SECONDS
        );
    }


    private int normalizeTeamCount(int value) {
        if (value < 2) {
            return 0;
        }

        return clamp(value, 2, MAX_TEAM_COUNT);
    }


    private void normalizeTeamAssignmentsLocked(RoomState room) {
        if (room.settings.teamCount < 2) {
            for (PlayerState player : room.players.values()) {
                player.teamNumber = 0;
            }

            return;
        }

        for (PlayerState player : room.players.values()) {
            if (
                player.spectator ||
                player.teamNumber < 1 ||
                player.teamNumber > room.settings.teamCount
            ) {
                player.teamNumber = 0;
            }
        }

        for (PlayerState player : room.players.values()) {
            if (!player.spectator && player.teamNumber == 0) {
                player.teamNumber = nextBalancedTeamLocked(room);
            }
        }
    }


    private void normalizeDoubleActionPlayerLocked(RoomState room) {
        if (room == null) { return; }
        LinkedHashSet<String> selected = new LinkedHashSet<String>();
        selected.addAll(room.settings.doubleActionUsernames);
        if (!isBlank(room.settings.doubleActionUsername)) { selected.add(room.settings.doubleActionUsername); }
        room.settings.doubleActionUsernames.clear();
        if (room.settings.teamCount >= 2) {
            for (String username : selected) {
                PlayerState player = room.players.get(clean(username));
                if (player != null && !player.spectator && player.teamNumber >= 1 && player.teamNumber <= room.settings.teamCount) {
                    if (!room.settings.doubleActionUsernames.contains(player.username)) { room.settings.doubleActionUsernames.add(player.username); }
                }
            }
        }
        room.settings.doubleActionUsername = room.settings.doubleActionUsernames.isEmpty()
                ? null : room.settings.doubleActionUsernames.get(0);
    }

    private boolean isDoubleActionPlayerLocked(RoomState room, PlayerState player) {
        return room != null && player != null && !player.spectator && room.settings.teamCount >= 2 &&
                (room.settings.doubleActionUsernames.contains(player.username) ||
                        player.username.equals(room.settings.doubleActionUsername));
    }


    /*
     * applyScore đã cộng scoreDelta cơ bản vào player.score. Người gánh đội
     * nhận thêm đúng một lần phần delta đó để tổng tác động điểm thành x2.
     * Cách này áp dụng đồng đều cho điểm đúng, FIRE/streak và cả điểm trừ khi sai.
     */
    private double applyDoubleActionScoreLocked(
            RoomState room,
            PlayerState player,
            double scoreDelta) {

        if (
            !isDoubleActionPlayerLocked(room, player) ||
            scoreDelta == 0D
        ) {
            return scoreDelta;
        }

        player.score = roundScoreToOneDecimal(
                player.score + scoreDelta
        );

        return roundScoreToOneDecimal(
                scoreDelta * 2D
        );
    }


    private int nextBalancedTeamLocked(RoomState room) {
        if (room.settings.teamCount < 2) {
            return 0;
        }

        int[] counts = new int[room.settings.teamCount + 1];

        for (PlayerState player : room.players.values()) {
            if (
                !player.spectator &&
                player.teamNumber >= 1 &&
                player.teamNumber <= room.settings.teamCount
            ) {
                counts[player.teamNumber] += 1;
            }
        }

        int selectedTeam = 1;

        for (int team = 2; team <= room.settings.teamCount; team++) {
            if (counts[team] < counts[selectedTeam]) {
                selectedTeam = team;
            }
        }

        return selectedTeam;
    }

    private void validatePlayersCanStartLocked(
            RoomState room) {

        int connected = 0;
        boolean hasTeamOne = false;
        boolean hasTeamTwo = false;

        for (PlayerState player : room.players.values()) {
            if (
                !player.connected ||
                player.spectator
            ) {
                continue;
            }

            connected += 1;

            if (player.teamNumber == 1) {
                hasTeamOne = true;
            } else if (player.teamNumber == 2) {
                hasTeamTwo = true;
            }
        }

        if (connected < 2) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "Cần ít nhất 2 người đang online để START."
            );
        }

        if (
            MODE_ESCAPE_DUMB_DEMON.equals(room.settings.mode) &&
            (!hasTeamOne || !hasTeamTwo)
        ) {
            throw new BattleOnlineException(
                    HttpStatus.BAD_REQUEST,
                    "THOÁT KHỎI QUỶ NGU cần ít nhất 1 người online ở mỗi đội."
            );
        }
        if (MODE_DEMON_DEFENSE.equals(room.settings.mode)) {
            Set<Integer> activeTeams = new LinkedHashSet<Integer>();
            for (PlayerState player : room.players.values()) {
                if (player.connected && !player.spectator && player.teamNumber > 0) { activeTeams.add(player.teamNumber); }
            }
            if (activeTeams.size() < 2) {
                throw new BattleOnlineException(HttpStatus.BAD_REQUEST,
                        "DIỆT QUỶ NGU cần ít nhất 2 đội có học sinh online.");
            }
        }
    }


    private void resetScoresLocked(
            RoomState room) {

        room.giftDrop = null;
        room.giftOpening = false;
        room.giftOpeningEndsAt = 0L;
        room.findMistakesQuestion = null;
        room.lastFindMistakesRank = 0;
        room.dumbBallPosition = 0;
        room.demonDefense = null;
        room.lastDemonSummaryAt = 0L;
        room.lastDemonWarningKey = "";
        room.dumbBallMaxDistance =
                calculateDumbBallMaxDistance(room);

        for (PlayerState player : room.players.values()) {
            resetPlayerMatchState(player);
            buildScoreMultiplierPlanLocked(room, player);
        }
    }


    private void resetPlayerMatchState(
            PlayerState player) {

        player.score = 0;
        player.streak = 0;
        player.unfreezeCharges = 0;
        player.giftCredits = 0;
        player.findMistakesRank = 0;
        player.giftCreditVersion = 0;
        player.demonRescues = 0;
        player.correctCount = 0;
        player.wrongCount = 0;
        player.wrongWords.clear();

        player.answeredClassicIndex = -1;

        player.currentQuestion = null;
        player.currentQuestionSequence = 0L;
        player.currentSkillType = null;
        player.pendingSkillType = null;
        player.pendingRedistributionEggId = null;
        player.pendingSkillTargetUsernames.clear();
        player.currentPassword = null;
        player.passwordResetSkillIssued = false;
        player.passwordSelectionRequired = false;
        player.passwordOptions.clear();
        player.pendingPasswordGuessTargetUsername = null;
        player.pendingPasswordGuessCorrectKey = null;
        player.passwordGuessOptions.clear();
        player.passwordGuessEndsAt = 0L;
        player.frozenUntil = 0L;
        player.invertedUntil = 0L;
        player.burningUntil = 0L;
        player.wrongAnswerPenaltyUntil = 0L;
        player.wrongAnswerQuestion = null;
        player.wrongAnswerCorrectAnswer = null;
        player.wrongAnswerSelectedAnswer = null;

        player.pendingWordIds.clear();
        player.rottenEggTargetUsernames.clear();
        player.uniqueWordIds.clear();
        player.scoreMultiplierPlan.clear();
        player.countdownReviewQuestions.clear();
    }


    private boolean allConnectedClassicAnsweredLocked(
            RoomState room) {

        int connected = 0;

        for (PlayerState player : room.players.values()) {
            if (
                !player.connected ||
                player.spectator ||
                (room.videoSynchronized && room.demonDefense != null && room.demonDefense.isEliminated(player.teamNumber))
            ) {
                continue;
            }

            connected += 1;

            if (
                player.answeredClassicIndex !=
                room.classicQuestionIndex
            ) {
                return false;
            }
        }

        return connected > 0;
    }


    private QuestionState currentClassicQuestionLocked(
            RoomState room) {

        if (
            room.classicQuestionIndex < 0 ||
            room.classicQuestionIndex >=
                room.classicQuestions.size()
        ) {
            return null;
        }

        return room.classicQuestions.get(
                room.classicQuestionIndex
        );
    }


    private RoomState requireRoom(
            String roomCode) {

        String code =
                normalizeRoomCode(
                    roomCode
                );

        RoomState room =
                rooms.get(code);

        if (room == null) {
            throw new BattleOnlineException(
                    HttpStatus.NOT_FOUND,
                    "Không tìm thấy phòng " +
                    code +
                    "."
            );
        }

        return room;
    }


    private PlayerState requirePlayer(
            RoomState room,
            String username) {

        PlayerState player =
                room.players.get(username);

        if (player == null) {
            throw new BattleOnlineException(
                    HttpStatus.FORBIDDEN,
                    "Bạn chưa JOIN phòng này."
            );
        }

        return player;
    }


    private void requireActivePlayer(
            PlayerState player) {

        if (player != null && player.spectator) {
            throw new BattleOnlineException(
                    HttpStatus.FORBIDDEN,
                    "Bạn đang ở chế độ khán giả và không thể trả lời hoặc sử dụng skill."
            );
        }
    }


    private void requireHost(
            RoomState room,
            String username) {

        if (
            !safe(
                room.hostUsername
            ).equals(username)
        ) {
            throw new BattleOnlineException(
                    HttpStatus.FORBIDDEN,
                    "Chỉ HOST mới được thực hiện thao tác này."
            );
        }
    }


    private void requireLobby(
            RoomState room) {

        if (!LOBBY.equals(room.status)) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "Phòng không còn ở trạng thái LOBBY."
            );
        }
    }


    private void requirePlaying(
            RoomState room) {

        if (!PLAYING.equals(room.status)) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "Trận hiện không ở trạng thái PLAYING."
            );
        }
    }


    private void promoteHostLocked(
            RoomState room) {

        PlayerState next = null;

        for (PlayerState player : room.players.values()) {
            next = player;
            break;
        }

        if (next == null) {
            room.hostUsername = null;
            room.hostUserId = null;
            return;
        }

        for (PlayerState player : room.players.values()) {
            player.host = false;
        }

        next.host = true;
        next.ready = true;

        room.hostUsername =
                next.username;
        room.hostUserId = next.userId;
        if (LOBBY.equals(room.status)) {
            next.spectator = true;
            next.teamNumber = 0;
        }
    }


    private void detachFromOldRooms(
            String username) {

        List<String> codes =
                new ArrayList<String>(
                    rooms.keySet()
                );

        for (String code : codes) {
            RoomState old =
                    rooms.get(code);

            if (old == null) {
                continue;
            }

            synchronized (old) {
                PlayerState player =
                        old.players.get(username);

                if (player == null) {
                    continue;
                }

                if (PLAYING.equals(old.status)) {
                    player.connected = false;
                    completeQuestionIfAllAnsweredLocked(old);
                } else {
                    old.players.remove(username);

                    if (
                        username.equals(
                            old.hostUsername
                        )
                    ) {
                        promoteHostLocked(old);
                    }
                }

                if (old.players.isEmpty()) {
                    destroyRoom(old.code);
                } else {
                    broadcastGeneric(old);
                }
            }
        }
    }


    private void destroyRoom(
            String roomCode) {

        String code =
                normalizeRoomCode(
                    roomCode
                );

        cancelClassicTimer(code);
        cancelGuessRevealTimer(code);
        cancelMatchTimer(code);
        cancelLobbyExpirationTimer(code);
        cancelFinishedExpirationTimer(code);

        RoomState removed = rooms.get(code);
        if (removed != null) {
            synchronized (removed) {
                if (rooms.get(code) == removed) {
                    cancelPreloadTimer(code);
                    cancelPasswordGuessTimersLocked(removed);
                    rooms.remove(code);
                }
            }
        }
    }


    /* =========================================================
       TIMER CLEANUP
       ========================================================= */

    private void scheduleFinishedExpiration(final RoomState room) {
        cancelFinishedExpirationTimer(room.code);
        final long deadline = System.currentTimeMillis() + FINISHED_EXPIRATION_MS;
        final long generation = ++room.finishedExpirationGeneration;
        room.finishedExpiresAt = deadline;

        ScheduledFuture<?> future = scheduler.schedule(new Runnable() {
            @Override
            public void run() {
                synchronized (room) {
                    /* A cancelled callback may already be waiting for this lock.
                     * Check both room identity and match deadline before removal. */
                    if (rooms.get(room.code) != room ||
                            !FINISHED.equals(room.status) ||
                            room.finishedExpiresAt != deadline ||
                            room.finishedExpirationGeneration != generation) {
                        return;
                    }
                    room.status = EXPIRED;
                    try {
                        broadcastGeneric(room);
                    } finally {
                        /* Still clean up if the notification cannot be delivered. */
                        destroyRoom(room.code);
                    }
                }
            }
        }, FINISHED_EXPIRATION_MS, TimeUnit.MILLISECONDS);

        finishedExpirationTimers.put(room.code, future);
    }

    private void cancelFinishedExpirationTimer(String roomCode) {
        ScheduledFuture<?> future = finishedExpirationTimers.remove(
                normalizeRoomCode(roomCode));
        if (future != null) {
            future.cancel(false);
        }
    }

    private void scheduleLobbyExpiration(
            final String roomCode) {

        final String code = normalizeRoomCode(roomCode);
        cancelLobbyExpirationTimer(code);

        ScheduledFuture<?> future =
                scheduler.schedule(
                    new Runnable() {
                        @Override
                        public void run() {
                            expireLobbyRoom(code);
                        }
                    },
                    LOBBY_EXPIRATION_MS,
                    TimeUnit.MILLISECONDS
                );

        lobbyExpirationTimers.put(code, future);
    }


    private void expireLobbyRoom(
            String roomCode) {

        String code = normalizeRoomCode(roomCode);
        RoomState room = rooms.get(code);

        if (room == null) {
            lobbyExpirationTimers.remove(code);
            return;
        }

        synchronized (room) {
            if (
                rooms.get(code) != room ||
                !LOBBY.equals(room.status)
            ) {
                lobbyExpirationTimers.remove(code);
                return;
            }

            /*
             * Đánh dấu trước khi broadcast để request START đang chờ lock
             * không thể khởi động lại một room vừa hết hạn.
             */
            room.status = EXPIRED;
        }

        /* Máy đang dùng WebSocket nhận EXPIRED ngay; polling nhận 404 sau đó. */
        broadcastGeneric(room);
        destroyRoom(code);
    }


    private void cancelLobbyExpirationTimer(
            String roomCode) {

        ScheduledFuture<?> future =
                lobbyExpirationTimers.remove(
                    normalizeRoomCode(roomCode)
                );

        if (future != null) {
            future.cancel(false);
        }
    }

    private void cancelClassicTimer(
            String roomCode) {

        ScheduledFuture<?> future =
                classicTimers.remove(
                    normalizeRoomCode(
                        roomCode
                    )
                );

        if (future != null) {
            future.cancel(false);
        }
    }


    private void cancelGuessRevealTimer(String roomCode) {
        ScheduledFuture<?> future = guessRevealTimers.remove(
                normalizeRoomCode(roomCode)
        );

        if (future != null) {
            future.cancel(false);
        }
    }


    private void cancelMatchTimer(
            String roomCode) {

        ScheduledFuture<?> demonTimer = demonTimers.remove(normalizeRoomCode(roomCode));
        if (demonTimer != null) { demonTimer.cancel(false); }

        ScheduledFuture<?> future =
                matchTimers.remove(
                    normalizeRoomCode(
                        roomCode
                    )
                );

        if (future != null) {
            future.cancel(false);
        }
    }


    private void cancelPreloadTimer(
            String roomCode) {

        ScheduledFuture<?> future =
                preloadTimers.remove(
                    normalizeRoomCode(
                        roomCode
                    )
                );

        if (future != null) {
            future.cancel(false);
        }
    }


    /* =========================================================
       UTIL
       ========================================================= */

    private PlayerIdentity findPlayerIdentity(
            String username) {

        Query query =
                entityManager.createQuery(
                    "select u.id, p.lastName, p.firstName, p.displayName, " +
                    "u.totalVocabularyWordsLearned, u.selectedLearningPet " +
                    "from User u left join u.person p " +
                    "where u.username = :username"
                );

        query.setParameter(
                "username",
                username
        );

        query.setMaxResults(1);

        @SuppressWarnings("unchecked")
        List<Object[]> rows =
                query.getResultList();

        if (
            rows == null ||
            rows.isEmpty()
        ) {
            throw new BattleOnlineException(
                    HttpStatus.UNAUTHORIZED,
                    "Không xác định được account hiện tại."
            );
        }

        Object[] row = rows.get(0);

        PlayerIdentity identity =
                new PlayerIdentity();

        identity.userId =
                row[0] instanceof Number
                        ? ((Number) row[0]).longValue()
                        : null;

        if (identity.userId == null) {
            throw new BattleOnlineException(
                    HttpStatus.UNAUTHORIZED,
                    "Không xác định được account hiện tại."
            );
        }

        String lastName =
                row.length > 1 && row[1] != null
                        ? String.valueOf(row[1])
                        : "";

        String firstName =
                row.length > 2 && row[2] != null
                        ? String.valueOf(row[2])
                        : "";

        String personDisplayName =
                row.length > 3 && row[3] != null
                        ? String.valueOf(row[3])
                        : "";

        /*
         * Bảng xếp hạng ưu tiên đúng thứ tự Last name + First name.
         */
        identity.displayName =
                clean(lastName + " " + firstName);

        if (isBlank(identity.displayName)) {
            identity.displayName =
                    clean(personDisplayName);
        }

        if (isBlank(identity.displayName)) {
            identity.displayName = "Người chơi";
        }

        long totalVocabularyWordsLearned =
                row.length > 4 && row[4] instanceof Number
                        ? Math.max(0L, ((Number) row[4]).longValue())
                        : 0L;
        identity.vocabularyExperienceLevel =
                User.calculateVocabularyExperienceLevel(
                        totalVocabularyWordsLearned
                );
        identity.selectedPetKey = normalizePetKey(
                row.length > 5 && row[5] != null
                        ? String.valueOf(row[5])
                        : PET_MAM_HOC
        );

        Query adminRoleQuery = entityManager.createQuery(
                "select r.id from User u join u.roles r " +
                "where u.id = :userId and r.name = :roleName"
        );
        adminRoleQuery.setParameter("userId", identity.userId);
        adminRoleQuery.setParameter("roleName", "ROLE_ADMIN");
        adminRoleQuery.setMaxResults(1);
        identity.allPetsUnlocked = !adminRoleQuery.getResultList().isEmpty();

        if (
            !identity.allPetsUnlocked && PET_CAPYBARA_EGG.equals(identity.selectedPetKey) &&
            identity.vocabularyExperienceLevel < CAPYBARA_UNLOCK_LEVEL
        ) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (
            !identity.allPetsUnlocked && PET_CUTE_PERRY.equals(identity.selectedPetKey) &&
            identity.vocabularyExperienceLevel < CUTE_PERRY_UNLOCK_LEVEL
        ) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (
            !identity.allPetsUnlocked && PET_CUTE_DOG.equals(identity.selectedPetKey) &&
            identity.vocabularyExperienceLevel < CUTE_DOG_UNLOCK_LEVEL
        ) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (
            !identity.allPetsUnlocked && PET_CUTE_TOM_CAT.equals(identity.selectedPetKey) &&
            identity.vocabularyExperienceLevel < CUTE_TOM_CAT_UNLOCK_LEVEL
        ) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (
            !identity.allPetsUnlocked && PET_CUTE_JERRY_MOUSE.equals(identity.selectedPetKey) &&
            identity.vocabularyExperienceLevel < CUTE_JERRY_MOUSE_UNLOCK_LEVEL
        ) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (
            !identity.allPetsUnlocked && PET_CUTE_TUFFY_MOUSE.equals(identity.selectedPetKey) &&
            identity.vocabularyExperienceLevel < CUTE_TUFFY_MOUSE_UNLOCK_LEVEL
        ) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (
            !identity.allPetsUnlocked && PET_CUTE_PIKACHU.equals(identity.selectedPetKey) &&
            identity.vocabularyExperienceLevel < CUTE_PIKACHU_UNLOCK_LEVEL
        ) {
            identity.selectedPetKey = PET_MAM_HOC;
        }

        if (!identity.allPetsUnlocked && PET_SPARKLING_LIGHTNING.equals(identity.selectedPetKey) &&
                identity.vocabularyExperienceLevel < SPARKLING_LIGHTNING_UNLOCK_LEVEL) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (!identity.allPetsUnlocked &&
                identity.vocabularyExperienceLevel < gokuPetUnlockLevel(identity.selectedPetKey)) {
            identity.selectedPetKey = PET_MAM_HOC;
        }

        if (!identity.allPetsUnlocked && identity.vocabularyExperienceLevel < dragonBallUnlockLevel(identity.selectedPetKey)) {
            identity.selectedPetKey = PET_MAM_HOC;
        }
        if (!identity.allPetsUnlocked && PET_ARAGONDA.equals(identity.selectedPetKey) && identity.vocabularyExperienceLevel < ARAGONDA_UNLOCK_LEVEL) { identity.selectedPetKey = PET_MAM_HOC; }
        identity.selectedPetKey = effectiveSeasonalPetKey(identity.selectedPetKey, identity.allPetsUnlocked);
        return identity;
    }


    private String newRoomCode() {
        for (
            int attempt = 0;
            attempt < 1000;
            attempt++
        ) {
            StringBuilder builder =
                    new StringBuilder();

            for (
                int index = 0;
                index < 6;
                index++
            ) {
                builder.append(
                    ROOM_CHARS[
                        random.nextInt(
                            ROOM_CHARS.length
                        )
                    ]
                );
            }

            String code =
                    builder.toString();

            if (!rooms.containsKey(code)) {
                return code;
            }
        }

        throw new BattleOnlineException(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "Không thể tạo mã phòng. Vui lòng thử lại."
        );
    }


    private BattleOnlineRoomSettingsDto copySettings(
            RoomSettingsState source) {

        BattleOnlineRoomSettingsDto dto =
                new BattleOnlineRoomSettingsDto();

        dto.setTopicIds(
                new ArrayList<Long>(
                    source.topicIds
                )
        );

        dto.setTopicNames(
                new ArrayList<String>(
                    source.topicNames
                )
        );

        dto.setMode(
                source.mode
        );

        dto.setQuestionCount(
                source.questionCount
        );

        dto.setSecondsPerQuestion(
                source.secondsPerQuestion
        );

        dto.setGuessLevels(
                new ArrayList<String>(source.guessLevels)
        );

        dto.setQuestionSource(source.questionSource);
        dto.setExerciseTestIds(new ArrayList<Long>(source.exerciseTestIds));
        dto.setShuffleExerciseQuestions(source.shuffleExerciseQuestions);
        dto.setGuessAdvanceMode(source.guessAdvanceMode);
        dto.setSkillsEnabled(source.skillsEnabled);
        dto.setDisabledSkillTypes(new ArrayList<String>(source.disabledSkillTypes));
        dto.setGiftSpawnSeconds(source.giftSpawnSeconds);
        dto.setGiftBasePoints(source.giftBasePoints);

        dto.setCountdownMinutes(
                source.countdownMinutes
        );

        dto.setWrongAnswerFreezeSeconds(
                source.wrongAnswerFreezeSeconds
        );

        dto.setTeamCount(
                source.teamCount
        );

        dto.setDoubleActionUsername(source.doubleActionUsername);
        List<String> carryNames = new ArrayList<String>(source.doubleActionUsernames);
        if (carryNames.isEmpty() && !isBlank(source.doubleActionUsername)) { carryNames.add(source.doubleActionUsername); }
        dto.setDoubleActionUsernames(carryNames);

        return dto;
    }


    private int displayTotal(
            RoomState room) {

        if ((PLAYING.equals(room.status) || FINISHED.equals(room.status)) &&
            isCountdownLikeMode(room.settings.mode) &&
            !room.countdownQuestionIds.isEmpty()) {
            return room.countdownQuestionIds.size();
        }

        if ((PLAYING.equals(room.status) || FINISHED.equals(room.status)) &&
            (MODE_CLASSIC.equals(room.settings.mode) ||
             MODE_GUESS_WORD.equals(room.settings.mode)) &&
            !room.classicQuestions.isEmpty()) {
            return room.classicQuestions.size();
        }

        int available = availableLevelWordCountLocked(room);
        if (available > 0) {
            return Math.min(room.settings.questionCount, available);
        }

        if (room.totalLessonWords > 0) {
            return room.totalLessonWords;
        }

        return room.rawQuestions.size();
    }


    private int calculateDumbBallMaxDistance(RoomState room) {
        return Math.max(
                1,
                (int) Math.ceil(displayTotal(room) * 0.20D)
        );
    }


    private int calculateDumbBallAnswerDistanceLocked(
            RoomState room,
            PlayerState player,
            boolean correct,
            boolean fireBoostApplied) {

        int distance = correct && fireBoostApplied ? 2 : 1;

        return isDoubleActionPlayerLocked(room, player)
                ? distance * 2
                : distance;
    }


    private void applyDumbBallAnswerLocked(
            RoomState room,
            PlayerState player,
            boolean correct,
            boolean fireBoostApplied) {

        if (!MODE_ESCAPE_DUMB_DEMON.equals(room.settings.mode)) {
            return;
        }

        if (player.teamNumber != 1 && player.teamNumber != 2) {
            throw new BattleOnlineException(
                    HttpStatus.CONFLICT,
                    "Người chơi phải thuộc ĐỘI 1 hoặc ĐỘI 2."
            );
        }

        int distance = calculateDumbBallAnswerDistanceLocked(
                room,
                player,
                correct,
                fireBoostApplied
        );
        int direction;

        if (player.teamNumber == 1) {
            direction = correct ? distance : -distance;
        } else {
            direction = correct ? -distance : distance;
        }

        room.dumbBallMaxDistance =
                calculateDumbBallMaxDistance(room);
        room.dumbBallPosition = clamp(
                room.dumbBallPosition + direction,
                -room.dumbBallMaxDistance,
                room.dumbBallMaxDistance
        );
    }


    private List<Long> cleanTopicIds(
            List<Long> source) {

        List<Long> result =
                new ArrayList<Long>();

        if (source == null) {
            return result;
        }

        for (Long id : source) {
            if (
                id != null &&
                !result.contains(id)
            ) {
                result.add(id);
            }
        }

        return result;
    }


    private List<String> cleanTopicNames(
            List<String> source) {

        List<String> result =
                new ArrayList<String>();

        if (source == null) {
            return result;
        }

        for (String value : source) {
            String text = clean(value);

            if (
                text.length() > 0 &&
                !result.contains(text)
            ) {
                result.add(text);
            }
        }

        return result;
    }


    private String normalizeMode(
            String value) {

        String mode =
                safe(value)
                    .toUpperCase(
                        Locale.ENGLISH
                    )
                    .trim();

        if (MODE_COUNTDOWN.equals(mode)) {
            return MODE_COUNTDOWN;
        }
        if (MODE_LUM_NGAY.equals(mode)) { return MODE_LUM_NGAY; }
        if (MODE_DEMON_DEFENSE.equals(mode) || "DIET_QUY_NGU".equals(mode)) { return MODE_DEMON_DEFENSE; }

        if (
            MODE_MONEY_BEG.equals(mode) ||
            "XIN_TIEN".equals(mode)
        ) {
            return MODE_MONEY_BEG;
        }

        if (
            MODE_ESCAPE_DUMB_DEMON.equals(mode) ||
            "WHO_IS_DUMBER".equals(mode) ||
            "XEM_AI_NGU_HON".equals(mode) ||
            "THOAT_KHOI_QUY_NGU".equals(mode)
        ) {
            return MODE_ESCAPE_DUMB_DEMON;
        }

        if (
            MODE_GUESS_WORD.equals(mode) ||
            "GUESS_THE_WORD".equals(mode)
        ) {
            return MODE_GUESS_WORD;
        }

        return MODE_CLASSIC;
    }


    private boolean isCountdownLikeMode(String mode) {
        return MODE_COUNTDOWN.equals(mode) ||
                MODE_LUM_NGAY.equals(mode) ||
                MODE_MONEY_BEG.equals(mode) ||
                MODE_ESCAPE_DUMB_DEMON.equals(mode) || MODE_DEMON_DEFENSE.equals(mode);
    }


    private String normalizeAnswerKey(
            String value) {

        String key =
                safe(value)
                    .toUpperCase(
                        Locale.ENGLISH
                    )
                    .trim();

        if (
            !"A".equals(key) &&
            !"B".equals(key) &&
            !"C".equals(key) &&
            !"D".equals(key)
        ) {
            return null;
        }

        return key;
    }


    private List<String> allGuessLevels() {
        List<String> levels = new ArrayList<String>();
        Collections.addAll(levels, "A1", "A2", "B1", "B2", "C1", "C2");
        return levels;
    }


    private List<String> normalizeGuessLevels(List<String> source) {
        List<String> result = new ArrayList<String>();
        if (source != null) {
            for (String value : source) {
                String level = normalizeGuessLevel(value);
                if (!isBlank(level) && !result.contains(level)) {
                    result.add(level);
                }
            }
        }
        return result.isEmpty() ? allGuessLevels() : result;
    }


    private String normalizeGuessLevel(String value) {
        String level = safe(value).toUpperCase(Locale.ENGLISH).trim();
        if ("A1".equals(level) || "A2".equals(level) ||
            "B1".equals(level) || "B2".equals(level) ||
            "C1".equals(level) || "C2".equals(level)) {
            return level;
        }
        return "";
    }


    private String normalizeGuessAdvanceMode(String value) {
        return GUESS_ADVANCE_HOST_CONTROL.equalsIgnoreCase(safe(value).trim())
                ? GUESS_ADVANCE_HOST_CONTROL
                : GUESS_ADVANCE_AUTO;
    }


    private String normalizeGuessAnswer(String value) {
        return clean(value).toLowerCase(Locale.ENGLISH);
    }


    /**
     * Parenthetical text at either edge is vocabulary metadata/a hint, not a
     * part students must type. Keep parentheses inside the actual phrase.
     */
    private String guessPlayableText(String value) {
        String original = clean(value);
        String playable = original
                .replaceAll("^(?:\\s*\\([^()]*\\)\\s*)+", "")
                .replaceAll("(?:\\s*\\([^()]*\\)\\s*)+$", "");
        playable = clean(playable);
        return isBlank(playable) ? original : playable;
    }


    private String maskedGuessWord(String answer, Set<Integer> revealedIndices) {
        String source = safe(answer);
        StringBuilder result = new StringBuilder();
        for (int index = 0; index < source.length(); index++) {
            char value = source.charAt(index);
            if (!Character.isLetterOrDigit(value) ||
                (revealedIndices != null && revealedIndices.contains(index))) {
                result.append(value);
            } else {
                result.append('_');
            }
        }
        return result.toString();
    }


    private String normalizeRoomCode(
            String value) {

        return safe(value)
                .toUpperCase(
                    Locale.ENGLISH
                )
                .replaceAll(
                    "[^A-Z0-9]",
                    ""
                )
                .trim();
    }


    private String normalizeText(
            String value) {

        return clean(value)
                .toLowerCase(
                    Locale.ENGLISH
                );
    }


    private String requireUsername(
            String username) {

        String result =
                clean(username);

        if (result.length() == 0) {
            throw new BattleOnlineException(
                    HttpStatus.UNAUTHORIZED,
                    "Bạn chưa đăng nhập."
            );
        }

        return result;
    }


    private int clamp(
            int value,
            int min,
            int max) {

        if (value < min) {
            return min;
        }

        if (value > max) {
            return max;
        }

        return value;
    }


    private String clean(
            String value) {

        return safe(value)
                .trim()
                .replaceAll(
                    "\\s+",
                    " "
                );
    }


    private String safe(
            String value) {

        return value != null
                ? value
                : "";
    }


    private boolean isBlank(
            String value) {

        return clean(value)
                .length() == 0;
    }


    @PreDestroy
    public void destroy() {
        for (String code : new ArrayList<String>(rooms.keySet())) {
            destroyRoom(code);
        }

        scheduler.shutdownNow();
    }


    /* =========================================================
       INTERNAL STATE
       ========================================================= */

    private static class PlayerIdentity {
        Long userId;
        String displayName;
        int vocabularyExperienceLevel;
        boolean allPetsUnlocked;
        String selectedPetKey = PET_MAM_HOC;
    }

    private static class RoomState {
        long createdAt = System.currentTimeMillis(), startedAt, updatedAt = createdAt;
        boolean adminTerminated;
        final Map<String, ScheduledFuture<?>> passwordGuessTimers = new LinkedHashMap<String, ScheduledFuture<?>>();
        boolean classicAutoAdvance = true, classicAnswerRevealed;
        com.globits.richy.dto.BattleOnlineVideoReviewDto videoReview;
        final Map<String, ClassicAnswerState> currentClassicAnswers = new LinkedHashMap<String, ClassicAnswerState>();
        long videoDemonPausedAt;
        long videoDemonPauseMillis;
        boolean videoSynchronized;
        String videoPhase;
        double videoPositionSeconds;
        long videoRevision;
        long videoQuestionRound;
        String code;
        String status;
        String hostUsername;
        Long hostUserId;

        long finishedExpiresAt = 0L;
        long finishedExpirationGeneration = 0L;
        boolean battleResultsSaved = false;
        String battleAttemptId = UUID.randomUUID().toString();

        Long ownerUserId;

        Map<String, PlayerState> players =
                new LinkedHashMap<String, PlayerState>();

        Set<String> kickedUsernames =
                new LinkedHashSet<String>();

        RoomSettingsState settings =
                new RoomSettingsState();

        /*
         * Lazy pool.
         */
        Map<Long, QuestionForGamesDto> rawQuestions =
                new LinkedHashMap<Long, QuestionForGamesDto>();

        /*
         * Câu + 4 đáp án được build sẵn trong background,
         * START không phải dựng hàng trăm câu cùng lúc.
         */
        Map<Long, QuestionState> preparedQuestions =
                new LinkedHashMap<Long, QuestionState>();

        List<Long> countdownQuestionIds =
                new ArrayList<Long>();

        int nextPreloadPage = 1;
        List<Long> vocabularyQuestionIds;
        int totalLessonWords = 0;

        boolean loadingQuestions = false;
        boolean allQuestionsLoaded = false;
        boolean preloadError = false;
        String preloadErrorMessage;
        BattleExercisePreload.Plan exerciseQuestionPlan;

        int preloadRetryCount = 0;
        long preloadGeneration = 0L;

        /*
         * CLASSIC.
         */
        List<QuestionState> classicQuestions =
                new ArrayList<QuestionState>();

        int classicQuestionIndex = -1;
        long questionEndsAt = 0L;
        boolean questionTimerPaused;
        long questionTimerRemainingMillis;
        int classicCorrectAnswerCount = 0;

        Set<Integer> revealedGuessIndices = new LinkedHashSet<Integer>();
        Map<String, GuessAnswerState> currentGuessAnswers =
                new LinkedHashMap<String, GuessAnswerState>();
        String lastGuessWord;
        String lastGuessMeaning;
        long lastGuessSequence = 0L;
        List<BattleOnlineGuessAnswerDto> lastGuessAnswers =
                new ArrayList<BattleOnlineGuessAnswerDto>();
        String guessPhase = GUESS_PHASE_QUESTION;
        boolean guessAnswerRevealed = false;
        long guessReviewEndsAt = 0L;

        /*
         * COUNTDOWN.
         */
        long matchEndsAt = 0L;
        boolean giftOpening;
        long giftOpeningEndsAt;
        QuestionState findMistakesQuestion;
        int lastFindMistakesRank;
        DemonDefenseGame demonDefense;
        GiftDropGame giftDrop;
        GiftLightningGame giftLightning;
        String lumLuckyAppearance = "PUMPKIN";
        long lastDemonSummaryAt;
        String lastDemonWarningKey = "";
        /** Diệt Quỷ Ngu: when each disconnected player went offline (game keeps counting them for a grace period). */
        final Map<String, Long> demonOfflineSince = new LinkedHashMap<String, Long>();

        /*
         * ESCAPE_DUMB_DEMON: âm gần ĐỘI 1, dương gần ĐỘI 2.
         */
        int dumbBallPosition = 0;
        int dumbBallMaxDistance = 1;

        Map<Integer, String> countdownSkillPlan =
                new LinkedHashMap<Integer, String>();

        long passwordResetAvailableAt = 0L;

        List<BattleOnlineEventDto> recentEvents =
                new ArrayList<BattleOnlineEventDto>();

        long nextEventId = 0L;
    }


    private static class RoomSettingsState {
        List<Long> topicIds =
                new ArrayList<Long>();

        List<String> topicNames =
                new ArrayList<String>();

        String questionSource = "VOCABULARY";
        List<Long> exerciseTestIds = new ArrayList<Long>();
        boolean shuffleExerciseQuestions = true;
        String mode = MODE_CLASSIC;
        boolean skillsEnabled = true;
        int giftSpawnSeconds = 3;
        int giftBasePoints = 10;
        List<String> disabledSkillTypes = new ArrayList<String>();

        int questionCount = 20;
        int secondsPerQuestion = 10;

        List<String> guessLevels = new ArrayList<String>();
        String guessAdvanceMode = GUESS_ADVANCE_AUTO;

        int countdownMinutes = 5;

        int wrongAnswerFreezeSeconds =
                DEFAULT_WRONG_ANSWER_FREEZE_SECONDS;

        int teamCount = 0;

        String doubleActionUsername;
        final List<String> doubleActionUsernames = new ArrayList<String>();
    }


    private static class PlayerState {
        Long userId;
        String username;
        String realName;
        String displayName;
        int vocabularyExperienceLevel;
        boolean allPetsUnlocked;
        String selectedPetKey = PET_MAM_HOC;

        boolean host;
        boolean spectator;
        boolean ready;
        boolean connected;

        double score;
        int streak;
        int giftCredits;
        int findMistakesRank;
        long giftCreditVersion;
        int unfreezeCharges;
        int demonRescues;
        int correctCount;
        int wrongCount;
        int teamNumber;

        /*
         * CLASSIC.
         */
        int answeredClassicIndex = -1;

        /*
         * COUNTDOWN.
         */
        QuestionState currentQuestion;
        long currentQuestionSequence = 0L;

        List<Long> pendingWordIds =
                new ArrayList<Long>();

        Set<Long> uniqueWordIds =
                new LinkedHashSet<Long>();

        Map<Long, Integer> scoreMultiplierPlan =
                new LinkedHashMap<Long, Integer>();

        Map<Long, CountdownReviewState> countdownReviewQuestions =
                new LinkedHashMap<Long, CountdownReviewState>();

        String currentSkillType;
        String pendingSkillType;
        String pendingRedistributionEggId;

        List<String> pendingSkillTargetUsernames =
                new ArrayList<String>();
        List<String> rottenEggTargetUsernames = new ArrayList<String>();

        String currentPassword;
        boolean passwordResetSkillIssued = false;
        boolean passwordSelectionRequired;

        Map<String, String> passwordOptions =
                new LinkedHashMap<String, String>();

        long passwordGuessEndsAt;
        String pendingPasswordGuessTargetUsername;
        String pendingPasswordGuessCorrectKey;

        Map<String, String> passwordGuessOptions =
                new LinkedHashMap<String, String>();

        long frozenUntil = 0L;
        long invertedUntil = 0L;
        long burningUntil = 0L;

        long wrongAnswerPenaltyUntil = 0L;
        String wrongAnswerQuestion;
        String wrongAnswerCorrectAnswer;
        String wrongAnswerSelectedAnswer;

        Map<Long, WrongWordState> wrongWords =
                new LinkedHashMap<Long, WrongWordState>();
    }


    private static class WrongWordState {
        Long questionId;
        String word;
        String meaning;
        String selectedAnswer;
    }


    private static class CountdownReviewState {
        Long questionId;
        long dueSequence;
    }


    private static class QuestionState {
        BattleExerciseQuestions.Turn exercise;
        Long id;
        String question;
        String pronounce;
        String meaning;
        String correctText;
        String maskedWord;
        String level;

        String correctKey;
        long sequence;

        List<OptionState> options =
                new ArrayList<OptionState>();
    }


    private static class OptionState {
        String key;
        String text;
    }


    private static class GuessAnswerState {
        String username;
        String displayName;
        String answer;
        boolean correct;
        int correctOrder;
        double scoreDelta;
    }

    private static class ClassicAnswerState {
        final String answer;
        final boolean correct;
        ClassicAnswerState(String answer, boolean correct) { this.answer = answer; this.correct = correct; }
    }
}
