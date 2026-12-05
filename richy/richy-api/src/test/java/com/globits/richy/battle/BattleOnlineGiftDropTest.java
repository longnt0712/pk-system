package com.globits.richy.battle;

import com.globits.richy.dto.*;
import com.globits.richy.service.BattleOnlineException;
import com.globits.richy.service.impl.BattleOnlineServiceImpl;
import java.lang.reflect.Constructor;
import java.util.*;
import java.util.concurrent.*;
import org.junit.*;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

public class BattleOnlineGiftDropTest {
    private BattleOnlineServiceImpl service;
    private Object room, alice, bob, host;
    private GiftDropGame pool;
    private Object state(String name) throws Exception {
        Constructor<?> c = Class.forName(BattleOnlineServiceImpl.class.getName() + "$" + name).getDeclaredConstructor();
        c.setAccessible(true); return c.newInstance();
    }
    private void set(Object o, String name, Object v) { ReflectionTestUtils.setField(o, name, v); }
    private Object get(Object o, String name) { return ReflectionTestUtils.getField(o, name); }
    private Object player(String name) throws Exception {
        Object p = state("PlayerState"); set(p,"username",name); set(p,"displayName",name); set(p,"connected",true); set(p,"ready",true); return p;
    }
    @Before @SuppressWarnings("unchecked") public void setup() throws Exception {
        service = new BattleOnlineServiceImpl(); set(service,"messagingTemplate",mock(SimpMessagingTemplate.class));
        room = state("RoomState"); set(room,"code","GIFTS1"); set(room,"hostUsername","host"); set(room,"status","PLAYING");
        set(room,"matchEndsAt",System.currentTimeMillis()+60000);
        set(room,"giftOpening",true); set(room,"giftOpeningEndsAt",System.currentTimeMillis()+60000);
        set(get(room,"settings"),"mode","LUM_NGAY"); set(get(room,"settings"),"skillsEnabled",false);
        alice=player("alice"); bob=player("bob"); host=player("host"); set(host,"host",true); set(host,"spectator",true);
        Map<String,Object> players=(Map<String,Object>)get(room,"players"); players.put("alice",alice); players.put("bob",bob); players.put("host",host);
        pool=new GiftDropGame(10,new Random() { public int nextInt(int bound) { return bound / 2; } }); set(room,"giftDrop",pool);
        ((Map<String,Object>)get(service,"rooms")).put("GIFTS1",room);
        service.getRoom("GIFTS1","alice");
    }
    @After public void cleanup() { service.destroy(); }
    private BattleOnlineGiftClaimDto request(String id) { BattleOnlineGiftClaimDto d=new BattleOnlineGiftClaimDto(); d.setGiftId(id); return d; }
    private BattleOnlineUseSkillDto redistributionRequest(String eggId, String source, String target) {
        BattleOnlineUseSkillDto request = new BattleOnlineUseSkillDto();
        request.setSkillType(BattleScoreRedistribution.SKILL_TYPE); request.setEggId(eggId);
        request.setSourceUsername(source); request.setTargetUsername(target);
        return request;
    }

    @Test @SuppressWarnings("unchecked")
    public void redistributionEggWorksWithoutFreezeAndWaitsForOneEligibleDonorAndRecipient() throws Exception {
        set(room, "giftOpening", false);
        set(get(room, "settings"), "skillsEnabled", true);
        set(get(room, "settings"), "disabledSkillTypes", Arrays.asList("FREEZE", "INVERT", "STEAL_SCORE"));
        set(alice, "score", 100D); set(bob, "score", 20D);
        set(host, "score", 1000D);
        set(alice, "giftCredits", 1);
        Map<String, Object> players = (Map<String, Object>) get(room, "players");
        double[] scores = {120D, 90D, 80D, 70D, 60D, 10D};
        for (int i = 0; i < scores.length; i++) {
            String name = "student" + i;
            Object student = player(name);
            set(student, "score", scores[i]);
            players.put(name, student);
        }
        pool = new GiftDropGame(10, new Random() {
            @Override public int nextInt(int bound) { return 0; }
        }, Collections.singletonList(BattleScoreRedistribution.SKILL_TYPE));
        set(room, "giftDrop", pool);
        BattleOnlineGiftClaimResultDto gift = service.claimGift("GIFTS1", "alice", request(pool.snapshot("alice").gifts.get(0).id));
        assertEquals(BattleScoreRedistribution.SKILL_TYPE, gift.getSkillType());
        BattleOnlineRoomDto.RedistributionChoice choice = gift.getRoom().getRedistributionChoice();
        assertEquals(new LinkedHashSet<>(Arrays.asList("student0", "alice")), choice.donors.keySet());
        assertEquals(Arrays.asList("bob", "student5"), choice.recipients);
        assertEquals(100D, (Double) get(alice, "score"), 0D);
        assertNull(service.getRoom("GIFTS1", "bob").getRedistributionChoice());

        set(alice, "score", 60D); set(bob, "score", 95D);
        set(alice, "displayName", "Updated name");
        BattleOnlineRoomDto.RedistributionChoice reloaded = service.getRoom("GIFTS1", "alice").getRedistributionChoice();
        assertEquals(Arrays.asList("student0", "alice"), reloaded.donorOrder);
        assertEquals(Arrays.asList("bob", "student5"), reloaded.recipients);
        assertEquals("alice", reloaded.playerNames.get("alice"));
        assertEquals(Integer.valueOf(5), reloaded.donors.get("alice"));

        try {
            service.useSkill("GIFTS1", "alice", redistributionRequest(choice.eggId, "student1", "bob"));
            fail("A player outside the top group cannot be charged");
        } catch (BattleOnlineException expected) { assertNotNull(service.getRoom("GIFTS1", "alice").getRedistributionChoice()); }
        BattleOnlineUseSkillDto use = redistributionRequest(choice.eggId, "alice", "bob");
        BattleOnlineRoomDto result = service.useSkill("GIFTS1", "alice", use);
        assertNull(result.getPendingSkillType());
        assertEquals(55D, (Double) get(alice, "score"), 0D);
        assertEquals(100D, (Double) get(bob, "score"), 0D);
        assertEquals(120D, (Double) get(players.get("student0"), "score"), 0D);
        assertEquals(10D, (Double) get(players.get("student5"), "score"), 0D);
        Map<String, Double> changes = result.getRecentEvents().get(0).getScoreChanges();
        assertEquals(2, changes.size());
        assertEquals(-5D, changes.get("alice"), 0D);
        assertEquals(5D, changes.get("bob"), 0D);
        try {
            service.useSkill("GIFTS1", "alice", use);
            fail("The same egg cannot transfer points twice");
        } catch (BattleOnlineException expected) { assertEquals(55D, (Double) get(alice, "score"), 0D); }
    }

    @Test public void moneyBegOffersAChoiceBeforeTransferringAnyPoints() throws Exception {
        set(room, "giftOpening", false);
        set(get(room, "settings"), "mode", "MONEY_BEG");
        set(get(room, "settings"), "skillsEnabled", true);
        set(bob, "score", 500D);
        BattleOnlineAnswerDto answer = answerRequest(alice, 7L, "A");
        set(alice, "currentSkillType", BattleScoreRedistribution.SKILL_TYPE);

        BattleOnlineAnswerResultDto result = service.answer("GIFTS1", "alice", answer);
        assertTrue(result.isCorrect());
        assertEquals(500D, (Double) get(bob, "score"), 0D);
        double scoreAfterAnswer = (Double) get(alice, "score");
        BattleOnlineRoomDto.RedistributionChoice choice = result.getRoom().getRedistributionChoice();
        assertNotNull(choice);
        assertEquals(Collections.singletonList("bob"), choice.donorOrder);
        assertEquals(Collections.singletonList("alice"), choice.recipients);
        assertEquals(Integer.valueOf(25), choice.donors.get("bob"));

        BattleOnlineRoomDto used = service.useSkill("GIFTS1", "alice", redistributionRequest(choice.eggId, "bob", "alice"));
        assertEquals(475D, (Double) get(bob, "score"), 0D);
        assertEquals(scoreAfterAnswer + 25D, (Double) get(alice, "score"), 0D);
        assertNull(used.getPendingSkillType());
    }

    @Test public void theLastFinalEggWaitsForSelectionBeforeResultsAreSaved() {
        set(room, "giftOpening", false);
        set(get(room, "settings"), "skillsEnabled", true);
        set(get(room, "settings"), "disabledSkillTypes", Collections.singletonList("FREEZE"));
        set(alice, "score", 120D);
        set(bob, "score", 10D);
        set(alice, "giftCredits", 1);

        GiftDropGame odds = new GiftDropGame(10, new Random(1), Arrays.asList("STEAL_SCORE", "INVERT", BattleScoreRedistribution.SKILL_TYPE));
        int[] weights = ReflectionTestUtils.invokeMethod(odds, "weightsForEffects", false, false, 0, System.currentTimeMillis());
        int redistributionTicket = weights[0] + weights[1] + weights[2] / 2;
        set(service, "random", new Random() {
            @Override public int nextInt(int bound) { return bound == 1000000 ? redistributionTicket : 0; }
        });
        ReflectionTestUtils.invokeMethod(service, "finishMatchLocked", room);
        BattleOnlineRoomDto opening = service.getRoom("GIFTS1", "alice");
        assertTrue(opening.isGiftOpening());

        BattleOnlineGiftClaimResultDto last = service.claimGift("GIFTS1", "alice", request(opening.getGiftDrop().gifts.get(0).id));
        assertEquals(BattleScoreRedistribution.SKILL_TYPE, last.getSkillType());
        assertEquals("PLAYING", last.getRoom().getStatus());
        assertEquals(Integer.valueOf(0), last.getRoom().getGiftCredits());
        assertEquals(120D, (Double) get(alice, "score"), 0D);
        BattleOnlineRoomDto finished = service.useSkill("GIFTS1", "alice",
                redistributionRequest(last.getRoom().getRedistributionChoice().eggId, "alice", "bob"));
        assertEquals("FINISHED", finished.getStatus());
        Map<String, Double> changes = finished.getRecentEvents().get(0).getScoreChanges();
        assertEquals(2, changes.size());
        assertEquals(-6D, changes.get("alice"), 0D);
        assertEquals(6D, changes.get("bob"), 0D);
        assertNull(finished.getPendingSkillType());
        assertEquals(114D, (Double) get(alice, "score"), 0D);
        assertEquals(16D, (Double) get(bob, "score"), 0D);
    }

    private int firstHatTicket() {
        GiftDropGame probability = new GiftDropGame(10,new Random(1));
        int[] weights = ReflectionTestUtils.invokeMethod(probability,"weightsForEffects",false,false,0,System.currentTimeMillis());
        return weights[0];
    }
    @SuppressWarnings("unchecked") private int firstTicketForReward(int level) {
        GiftDropGame probability = new GiftDropGame(10,new Random(1));
        int[] weights = ReflectionTestUtils.invokeMethod(probability,"weightsForEffects",false,false,0,System.currentTimeMillis());
        List<PetRewardCatalog.Reward> catalog = (List<PetRewardCatalog.Reward>)get(probability,"rewards");
        int ticket = weights[0] + weights[1];
        for (int i = 0; i < catalog.size(); i++) { if (catalog.get(i).level == level) { return ticket; } ticket += weights[2 + i]; }
        throw new AssertionError("Missing reward " + level);
    }
    private void rejected(String username, String id) {
        try { service.claimGift("GIFTS1",username,request(id)); fail("Claim must be rejected"); } catch(BattleOnlineException expected) {}
    }
    private BattleOnlineAnswerDto answerRequest() throws Exception {
        return answerRequest(alice, 1L, "A");
    }

    private BattleOnlineRoomDto startFindMistakesRace(String... additionalPlayers) throws Exception {
        set(room, "status", "LOBBY");
        @SuppressWarnings("unchecked") Map<String, Object> players = (Map<String, Object>) get(room, "players");
        for (String username : additionalPlayers) { players.put(username, player(username)); }
        BattleExerciseQuestionsTest.prepareRoomWithExercise(service, room, BattleExerciseQuestionsTest.findMistakesTest());
        List<Long> ids = Collections.singletonList(100L);
        Constructor<BattleExercisePreload.Plan> constructor = BattleExercisePreload.Plan.class
                .getDeclaredConstructor(Long.class, Map.class, List.class, List.class);
        constructor.setAccessible(true);
        set(room, "exerciseQuestionPlan", constructor.newInstance(null, Collections.emptyMap(), Collections.emptyList(), ids));
        BattleOnlineRoomSettingsDto settings = new BattleOnlineRoomSettingsDto();
        settings.setQuestionSource("COMPREHENSIVE");
        settings.setExerciseTestIds(ids);
        settings.setMode("CLASSIC");
        settings.setCountdownMinutes(2);
        assertEquals("LUM_NGAY", service.updateSettings("GIFTS1", "host", settings).getSettings().getMode());
        return service.startMatch("GIFTS1", "host");
    }

    private BattleOnlineAnswerResultDto submitFindMistakes(String username, boolean complete) {
        return submitFindMistakes(username, complete, false);
    }

    private BattleOnlineAnswerResultDto submitFindMistakes(String username, boolean complete, boolean autoSubmitted) {
        BattleOnlineQuestionDto question = service.getRoom("GIFTS1", username).getCurrentQuestion();
        BattleOnlineAnswerDto answer = new BattleOnlineAnswerDto();
        answer.setQuestionId(question.getId());
        answer.setQuestionSequence(question.getSequence());
        answer.setAutoSubmitted(autoSubmitted);
        Map<String, List<String>> values = new LinkedHashMap<>();
        values.put("103", Collections.singletonList("2|went"));
        if (complete) {
            values.put("104", Collections.singletonList("3|bought"));
            values.put("105", Collections.singletonList("4|two loaves of bread"));
            values.put("106", Collections.singletonList("5|ran into"));
        }
        answer.setExerciseAnswers(values);
        return service.answer("GIFTS1", username, answer);
    }

    @Test public void theRaceRanksCompleteSubmissionsAndOpensOneEggPerPlayerTogether() throws Exception {
        BattleOnlineRoomDto started = startFindMistakesRace("carol", "dave");
        assertTrue(started.isFindMistakesRace());
        assertFalse(started.isVideoSynchronized());
        assertEquals(4, started.getCurrentQuestion().getExercise().items.size());
        assertEquals(4, started.getFindMistakesPlayers());
        assertTrue(started.getMatchEndsAt() - started.getServerTime() > 110000L);
        rejected("alice", "anything");
        assertFalse(submitFindMistakes("bob", false).isCorrect());
        assertEquals(Integer.valueOf(0), service.getRoom("GIFTS1", "bob").getFindMistakesRank());

        String[] participants = {"alice", "bob", "carol", "dave"};
        int[] floors = {40, 30, 10, 0};
        for (int i = 0; i < participants.length; i++) {
            BattleOnlineAnswerResultDto finished = submitFindMistakes(participants[i], true);
            assertTrue(finished.isCorrect());
            assertEquals(Integer.valueOf(i + 1), finished.getRoom().getFindMistakesRank());
            assertEquals(floors[i], finished.getRoom().getFindMistakesEggMinimum());
            assertEquals(i == participants.length - 1, finished.getRoom().isGiftOpening());
        }
        for (int i = 0; i < participants.length; i++) {
            BattleOnlineRoomDto opening = service.getRoom("GIFTS1", participants[i]);
            assertEquals(Integer.valueOf(1), opening.getGiftCredits());
            assertNull(opening.getCurrentQuestion());
            BattleOnlineGiftClaimResultDto egg = service.claimGift("GIFTS1", participants[i], request(opening.getGiftDrop().gifts.get(0).id));
            assertTrue(egg.getPoints() >= floors[i]);
        }
        assertEquals("FINISHED", service.getRoom("GIFTS1", "alice").getStatus());
    }

    @Test public void theRaceWaitsUntilTheDeadlineAndGivesAnUnfinishedPlayerANormalEgg() throws Exception {
        startFindMistakesRace();
        assertTrue(submitFindMistakes("alice", true).isCorrect());
        assertFalse(service.getRoom("GIFTS1", "alice").isGiftOpening());
        try { submitFindMistakes("alice", true); fail("Completed player must wait"); } catch (BattleOnlineException expected) {}
        try { service.finishMatch("GIFTS1", "host"); fail("Timer must remain open"); } catch (BattleOnlineException expected) {}
        set(room, "matchEndsAt", System.currentTimeMillis() - 2000L);
        service.finishMatch("GIFTS1", "host");
        BattleOnlineRoomDto unfinished = service.getRoom("GIFTS1", "bob");
        assertTrue(unfinished.isGiftOpening());
        assertEquals(Integer.valueOf(0), unfinished.getFindMistakesRank());
        assertEquals(0, unfinished.getFindMistakesEggMinimum());
        assertEquals(Integer.valueOf(1), unfinished.getGiftCredits());
    }

    @Test public void theRaceGradesTheLastTimedCorrectionBeforeOpeningEggs() throws Exception {
        startFindMistakesRace();
        assertTrue(submitFindMistakes("alice", true).isCorrect());
        set(room, "matchEndsAt", System.currentTimeMillis() - 50L);
        try { service.finishMatch("GIFTS1", "host"); fail("Await the timed submissions"); } catch (BattleOnlineException expected) {}
        try { submitFindMistakes("bob", true); fail("Manual submissions are closed"); } catch (BattleOnlineException expected) {}

        BattleOnlineAnswerResultDto result = submitFindMistakes("bob", true, true);
        assertTrue(result.isCorrect());
        assertEquals(Integer.valueOf(2), result.getRoom().getFindMistakesRank());
        assertTrue(result.getRoom().isGiftOpening());
    }

    @Test public void rankedEggsNeverResolveToLowPointRewardsAndOrdinaryEggsKeepTheirOriginalDraw() {
        GiftDropGame game = new GiftDropGame(1, new Random() {
            @Override public int nextInt(int bound) { return 0; }
        });
        Map<String, Integer> credits = new LinkedHashMap<>();
        Map<String, Integer> floors = new LinkedHashMap<>();
        for (int floor : new int[] {40, 30, 10, 0}) {
            String player = "min" + floor;
            credits.put(player, 1);
            floors.put(player, floor);
        }
        game.prepareFinalPools(credits, floors);
        for (Map.Entry<String, Integer> entry : floors.entrySet()) {
            String player = entry.getKey();
            boolean ranked = entry.getValue() > 0;
            GiftDropGame.Gift reward = game.claim(player, game.snapshot(player).gifts.get(0).id, ranked);
            if (ranked) {
                assertTrue(reward.points >= entry.getValue());
            } else {
                assertEquals(GiftDropGame.ROTTEN_EGG_LEVEL, reward.rewardLevel);
            }
        }
    }
    private BattleOnlineAnswerDto answerRequest(Object player, long sequence, String answerKey) throws Exception {
        Object q = state("QuestionState");
        set(q, "id", 7L); set(q, "question", "hello"); set(q, "correctKey", "A"); set(q, "correctText", "xin chào");
        set(player, "currentQuestion", q); set(player, "currentQuestionSequence", sequence);
        BattleOnlineAnswerDto answer = new BattleOnlineAnswerDto();
        answer.setQuestionId(7L); answer.setQuestionSequence(sequence); answer.setAnswerKey(answerKey);
        return answer;
    }

    @Test public void answersEarnCreditsAndUpdateStreakButNeverChangeScoreOrGrantQuestionSkills() throws Exception {
        set(room,"giftOpening",false);
        set(get(room,"settings"),"skillsEnabled",true); set(get(room,"settings"),"teamCount",2);
        set(get(room,"settings"),"doubleActionUsername","alice"); set(alice,"teamNumber",1);
        set(alice,"score",7.5D); set(alice,"streak",9); set(alice,"currentSkillType","FREEZE");
        BattleOnlineAnswerResultDto right = service.answer("GIFTS1","alice",answerRequest());
        assertTrue(right.isCorrect()); assertEquals(7.5D,(Double)get(alice,"score"),0D); assertEquals(10,get(alice,"streak"));
        assertEquals(1,get(alice,"giftCredits")); assertNull(get(alice,"pendingSkillType"));
        assertTrue(right.getMessage().contains("lượt bóc trứng"));
        BattleOnlineAnswerDto wrong=answerRequest(); wrong.setAnswerKey("B");
        service.answer("GIFTS1","alice",wrong);
        assertEquals(7.5D,(Double)get(alice,"score"),0D); assertEquals(0,get(alice,"streak")); assertEquals(1,get(alice,"giftCredits"));
    }

    @Test public void newSelectablePetFormsAreAwardedByTheServerWithoutUnlockingTheProfilePet() {
        for (final PetRewardCatalog.Reward reward : PetRewardCatalog.rewards()) {
            if (reward.level < 22 || reward.level > 28 || !reward.isAvailableAt(System.currentTimeMillis())) { continue; }
            final int selectedTicket = firstTicketForReward(reward.level);
            pool = new GiftDropGame(10,new Random(){@Override public int nextInt(int bound){return selectedTicket;}});
            set(room,"giftDrop",pool);set(room,"giftOpening",true);set(alice,"giftCredits",2);set(alice,"score",0D);
            Object profileLevel = get(alice,"vocabularyExperienceLevel"), selectedPet = get(alice,"selectedPetKey");
            BattleOnlineGiftClaimResultDto result = service.claimGift("GIFTS1","alice",request(pool.snapshot("alice").gifts.get(0).id));
            assertEquals(reward.level,result.getRewardLevel());assertEquals(reward.image,result.getRewardImage());assertEquals(reward.label,result.getRewardLabel());
            assertEquals(10D * (reward.referenceLevel + 1),result.getPoints(),0D);
            assertEquals(profileLevel,get(alice,"vocabularyExperienceLevel"));assertEquals(selectedPet,get(alice,"selectedPetKey"));
            assertEquals(reward.image,result.getRoom().getGiftDrop().claims.get(0).rewardImage);
        }
    }

    @Test public void eachTargetedSkillEggPreservesTheUnansweredQuestion() throws Exception {
        set(get(room,"settings"),"skillsEnabled",true);
        for (final String type : GiftDropGame.SKILL_TYPES) {
            if (BattleScoreRedistribution.SKILL_TYPE.equals(type)) { continue; }
            set(room,"giftOpening",true);
            pool=new GiftDropGame(10,new Random() { public int nextInt(int bound) { return 0; } },Collections.singletonList(type));
            set(room,"giftDrop",pool); service.getRoom("GIFTS1","alice"); answerRequest();
            Object question=get(alice,"currentQuestion"); set(alice,"giftCredits",2); set(alice,"score",0D); set(bob,"score",100D);
            String id=pool.snapshot("alice").gifts.get(0).id;
            BattleOnlineGiftClaimResultDto result=service.claimGift("GIFTS1","alice",request(id));
            assertEquals(type,result.getSkillType()); assertEquals(type,result.getRoom().getPendingSkillType());
            assertEquals(0D,result.getPoints(),0D); assertEquals(0D,(Double)get(alice,"score"),0D);
            assertTrue(result.getRoom().getPendingSkillTargetUsernames().contains("bob"));
            assertEquals(type,result.getRoom().getGiftDrop().claims.get(0).skillType);
            assertEquals("alice",result.getRoom().getGiftDrop().claims.get(0).username);
            rejected("alice",id); assertEquals(1,get(alice,"giftCredits"));
            set(room,"giftOpening",false);
            BattleOnlineUseSkillDto skill=new BattleOnlineUseSkillDto(); skill.setTargetUsername("bob");
            BattleOnlineRoomDto used=service.useSkill("GIFTS1","alice",skill);
            assertNull(used.getPendingSkillType()); assertSame(question,get(alice,"currentQuestion")); assertEquals(1L,get(alice,"currentQuestionSequence"));
            assertEquals(type,used.getRecentEvents().get(0).getType());
            if ("FREEZE".equals(type)) { assertTrue((Long)get(bob,"frozenUntil")>System.currentTimeMillis()); }
            if ("INVERT".equals(type)) { assertTrue((Long)get(bob,"invertedUntil")>System.currentTimeMillis()); }
            if ("STEAL_SCORE".equals(type)) { assertEquals(5D,(Double)get(alice,"score"),0D); assertEquals(95D,(Double)get(bob,"score"),0D); }
        }
    }

    @Test public void eachCorrectAnswerEarnsOneCreditAndDuplicateOrWrongAnswersEarnNone() throws Exception {
        set(room,"giftOpening",false);
        BattleOnlineAnswerDto request=answerRequest();
        BattleOnlineAnswerResultDto result=service.answer("GIFTS1","alice",request);
        assertTrue(result.isCorrect()); assertEquals(Integer.valueOf(1),result.getRoom().getGiftCredits()); assertEquals(Long.valueOf(1),result.getRoom().getGiftCreditVersion());
        try { service.answer("GIFTS1","alice",request); fail("Duplicate answer rejected"); } catch(BattleOnlineException expected) {}
        assertEquals(1,get(alice,"giftCredits"));
        request=answerRequest(); request.setAnswerKey("B"); assertFalse(service.answer("GIFTS1","alice",request).isCorrect());
        assertEquals(1,get(alice,"giftCredits"));
    }

    @Test public void aClaimConsumesOneCreditAndAddsOnlyServerSelectedPoints() {
        String id=pool.snapshot("alice").gifts.get(0).id; set(alice,"giftCredits",2); set(alice,"score",5D);
        BattleOnlineGiftClaimResultDto result=service.claimGift("GIFTS1","alice",request(id));
        double expected = result.getRewardLevel() >= 1001 && result.getRewardLevel() <= 1007
                ? 10D * (result.getRewardLevel() - 1000) : 10D * (result.getRewardLevel() + 1);
        assertEquals(expected,result.getPoints(),0D);
        assertEquals(5D+result.getPoints(),(Double)get(alice,"score"),0D); assertEquals(Integer.valueOf(1),result.getRoom().getGiftCredits());
        assertEquals(1,result.getRoom().getGiftDrop().claims.size());
        assertEquals(result.getPoints(),result.getRoom().getGiftDrop().claims.get(0).points,0D);
        PetRewardCatalog.Reward selectedReward = null;
        for (PetRewardCatalog.Reward reward : PetRewardCatalog.rewards()) {
            if (reward.level == result.getRewardLevel()) { selectedReward = reward; break; }
        }
        assertNotNull(selectedReward);
        assertEquals(selectedReward.image,result.getRewardImage());
        assertEquals(selectedReward.label,result.getRewardLabel());
        assertEquals(result.getRewardImage(),result.getRoom().getGiftDrop().claims.get(0).rewardImage);
        assertEquals(result.getRewardLabel(),result.getRoom().getGiftDrop().claims.get(0).rewardLabel);
        rejected("alice",id); assertEquals(1,get(alice,"giftCredits"));
        assertEquals(5D+result.getPoints(),(Double)get(alice,"score"),0D);
        BattleOnlineRoomDto publicRoom=ReflectionTestUtils.invokeMethod(service,"snapshotLocked",room,(String)null);
        assertNull(publicRoom.getGiftCredits()); assertNull(publicRoom.getGiftCreditVersion()); assertEquals(3,publicRoom.getGiftDrop().capacity); assertNull(publicRoom.getGiftDrop().gifts);
        assertEquals(result.getRewardImage(),publicRoom.getGiftDrop().claims.get(0).rewardImage);
        assertEquals(result.getRewardLabel(),publicRoom.getGiftDrop().claims.get(0).rewardLabel);
    }

    @Test public void futurePetsExposeMetadataOnlyAfterAPrivateCreditBackedClaim() throws Exception {
        PetRewardCatalog.Reward future = new PetRewardCatalog.Reward(23,"assets/images/learning-pets/future-pet/pet-level-23.png","Pet mới");
        pool = new GiftDropGame(10,new Random() { @Override public int nextInt(int bound) { return bound - 1; } },
                Collections.<String>emptyList(),Arrays.asList(PetRewardCatalog.rewards().get(0),future));
        set(room,"giftDrop",pool);
        BattleOnlineRoomDto before = service.getRoom("GIFTS1","alice");
        String json = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(before.getGiftDrop());
        assertFalse(json.contains("rewardImage")); assertFalse(json.contains("rewardLabel")); assertFalse(json.contains("rewardLevel"));
        String id = before.getGiftDrop().gifts.get(0).id;
        set(alice,"giftCredits",2); set(alice,"score",5D); set(bob,"giftCredits",1);
        rejected("bob",id); assertEquals(1,get(bob,"giftCredits"));
        BattleOnlineGiftClaimResultDto result = service.claimGift("GIFTS1","alice",request(id));
        assertEquals(23,result.getRewardLevel()); assertEquals(240D,result.getPoints(),0D);
        assertEquals(future.image,result.getRewardImage()); assertEquals(future.label,result.getRewardLabel());
        assertEquals(245D,(Double)get(alice,"score"),0D); assertEquals(1,get(alice,"giftCredits"));
        rejected("alice",id); assertEquals(245D,(Double)get(alice,"score"),0D); assertEquals(1,get(alice,"giftCredits"));
        BattleOnlineRoomDto hostRoom = service.getRoom("GIFTS1","host");
        GiftDropGame.ClaimRecord claim = hostRoom.getGiftDrop().claims.get(0);
        assertEquals(future.image,claim.rewardImage); assertEquals(future.label,claim.rewardLabel);
        assertEquals("alice",claim.username); assertEquals(23,claim.rewardLevel); assertEquals(240D,claim.points,0D);
        assertEquals(1,hostRoom.getGiftDrop().claims.size());
    }

    @Test public void claimingPerryUsesMamHocPointsAndPublishesPerrysOwnImageAndLabel() throws Exception {
        final int perryTicket = firstTicketForReward(21);
        pool = new GiftDropGame(10,new Random() { @Override public int nextInt(int bound) { return perryTicket; } });
        set(room,"giftDrop",pool);
        BattleOnlineRoomDto before = service.getRoom("GIFTS1","alice");
        String json = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(before.getGiftDrop());
        assertFalse(json.contains("Perry")); assertFalse(json.contains("rewardLevel"));
        set(alice,"giftCredits",1); set(alice,"score",5D);
        BattleOnlineGiftClaimResultDto result = service.claimGift("GIFTS1","alice",request(before.getGiftDrop().gifts.get(0).id));
        assertEquals(21,result.getRewardLevel()); assertEquals(30D,result.getPoints(),0D);
        assertEquals("Perry",result.getRewardLabel());
        assertTrue(result.getRewardImage().startsWith("assets/images/learning-pets/perry/"));
        assertEquals(35D,(Double)get(alice,"score"),0D); assertEquals(0,get(alice,"giftCredits"));
        GiftDropGame.ClaimRecord claim = service.getRoom("GIFTS1","host").getGiftDrop().claims.get(0);
        assertEquals(21,claim.rewardLevel); assertEquals("Perry",claim.rewardLabel);
        assertEquals(result.getRewardImage(),claim.rewardImage); assertEquals(30D,claim.points,0D);
    }

    @Test public void noCreditSpectatorFreezeWrongPenaltyAndOtherModesCannotClaim() {
        String id=pool.snapshot("alice").gifts.get(0).id;
        rejected("alice",id); set(host,"giftCredits",1); rejected("host",id); set(alice,"giftCredits",1);
        set(alice,"frozenUntil",System.currentTimeMillis()+5000); rejected("alice",id); set(alice,"frozenUntil",0L);
        set(alice,"wrongAnswerPenaltyUntil",System.currentTimeMillis()+5000); rejected("alice",id); set(alice,"wrongAnswerPenaltyUntil",0L);
        set(get(room,"settings"),"mode","COUNTDOWN"); rejected("alice",id); set(get(room,"settings"),"mode","LUM_NGAY");
        rejected("alice","invented"); assertEquals(1,get(alice,"giftCredits")); assertEquals(0D,(Double)get(alice,"score"),0D);
        assertNotNull(service.claimGift("GIFTS1","alice",request(id)));
    }

    @Test public void eachAccountOwnsThreeEggsAndCannotClaimFromAnotherPlayersPool() {
        BattleOnlineRoomDto a=service.getRoom("GIFTS1","alice"), b=service.getRoom("GIFTS1","bob");
        assertEquals(3,a.getGiftDrop().gifts.size()); assertEquals(3,b.getGiftDrop().gifts.size());
        String aliceEgg=a.getGiftDrop().gifts.get(0).id, bobEgg=b.getGiftDrop().gifts.get(0).id;
        set(alice,"giftCredits",1); set(bob,"giftCredits",1);
        rejected("bob",aliceEgg); assertEquals(1,get(bob,"giftCredits"));
        service.claimGift("GIFTS1","alice",request(aliceEgg));
        assertEquals(bobEgg,service.getRoom("GIFTS1","bob").getGiftDrop().gifts.get(0).id);
        assertEquals(3,service.getRoom("GIFTS1","alice").getGiftDrop().gifts.size());
        service.claimGift("GIFTS1","bob",request(bobEgg));
        assertEquals(2,pool.snapshot().claims.size());
    }

    @Test public void nonVideoAnswersCanOpenEggsImmediatelyAndKeepUnusedCreditsForTheFinalPhase() {
        set(room,"videoSynchronized",false); set(room,"giftOpening",false); set(room,"giftOpeningEndsAt",0L);
        set(alice,"giftCredits",1); String id=pool.snapshot("alice").gifts.get(0).id;
        BattleOnlineGiftClaimResultDto claimed=service.claimGift("GIFTS1","alice",request(id));
        assertEquals("PLAYING",claimed.getRoom().getStatus()); assertFalse(claimed.getRoom().isGiftOpening());
        assertEquals(Integer.valueOf(0),claimed.getRoom().getGiftCredits()); assertEquals(3,claimed.getRoom().getGiftDrop().capacity);
        assertEquals(3,claimed.getRoom().getGiftDrop().gifts.size());
        set(alice,"giftCredits",1); ReflectionTestUtils.invokeMethod(service,"finishMatchLocked",room);
        BattleOnlineRoomDto finished=service.getRoom("GIFTS1","alice");
        assertEquals("PLAYING",finished.getStatus()); assertTrue(finished.isGiftOpening());
        assertEquals(Integer.valueOf(1),finished.getGiftCredits()); assertNull(finished.getCurrentQuestion());
        BattleOnlineGiftClaimResultDto last=service.claimGift("GIFTS1","alice",request(finished.getGiftDrop().gifts.get(0).id));
        assertEquals("FINISHED",last.getRoom().getStatus());
    }

    @Test public void selectedTeamCarrierAlsoReceivesDoubleGiftPoints() {
        set(get(room,"settings"),"teamCount",2); set(get(room,"settings"),"doubleActionUsername","alice"); set(alice,"teamNumber",1); set(alice,"giftCredits",1);
        BattleOnlineGiftClaimResultDto result=service.claimGift("GIFTS1","alice",request(pool.snapshot("alice").gifts.get(0).id));
        double expected = result.getRewardLevel() >= 1001 && result.getRewardLevel() <= 1007
                ? 20D * (result.getRewardLevel() - 1000) : 20D * (result.getRewardLevel() + 1);
        assertEquals(expected,result.getPoints(),0D); assertEquals(result.getPoints(),(Double)get(alice,"score"),0D);
    }

    @Test public void rottenEggScoresExactlyHalfAPointEvenForTheDoubleCarrierAndCannotBeReused() {
        pool=new GiftDropGame(10000,new Random() { public int nextInt(int bound) { return 0; } });
        set(room,"giftDrop",pool); service.getRoom("GIFTS1","alice");
        set(get(room,"settings"),"teamCount",2); set(get(room,"settings"),"doubleActionUsername","alice"); set(alice,"teamNumber",1);
        set(alice,"giftCredits",2); set(alice,"score",3.5D);
        String id=pool.snapshot("alice").gifts.get(0).id;
        BattleOnlineGiftClaimResultDto result=service.claimGift("GIFTS1","alice",request(id));
        assertEquals(GiftDropGame.ROTTEN_EGG_LEVEL,result.getRewardLevel()); assertEquals(0.5D,result.getPoints(),0D); assertEquals(4D,(Double)get(alice,"score"),0D);
        String json;
        try { json=new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(result); } catch(Exception error) { throw new AssertionError(error); }
        assertTrue(json.contains("\"points\":0.5"));
        rejected("alice",id); assertEquals(4D,(Double)get(alice,"score"),0D); assertEquals(1,get(alice,"giftCredits"));
    }

    @Test public void throwingRottenEggsCostsThreeAndOnlyMarksTheChosenPlayer() throws Exception {
        set(room, "giftOpening", false);
        set(get(room, "settings"), "skillsEnabled", true);
        pool = new GiftDropGame(10, new Random() { public int nextInt(int bound) { return 0; } });
        set(room, "giftDrop", pool);
        set(alice, "giftCredits", 4);
        BattleOnlineUseSkillDto skill = new BattleOnlineUseSkillDto();
        skill.setSkillType("ROTTEN_EGG_THROW");
        skill.setTargetUsername("bob");
        for (int count = 1; count <= 4; count++) {
            String id = pool.snapshot("alice").gifts.get(0).id;
            BattleOnlineGiftClaimResultDto claimed = service.claimGift("GIFTS1", "alice", request(id));
            assertEquals(GiftDropGame.ROTTEN_EGG_LEVEL, claimed.getRewardLevel());
            assertEquals(Integer.valueOf(count), giftPlayer(claimed.getRoom(), "alice").getRottenEggCount());
            if (count < 3) { rejectedThrow(skill); }
        }

        skill.setTargetUsername("alice");
        rejectedThrow(skill);
        skill.setTargetUsername("host");
        rejectedThrow(skill);
        skill.setTargetUsername("bob");
        set(bob, "connected", false);
        rejectedThrow(skill);
        set(bob, "connected", true);
        assertEquals(4, pool.rottenEggCount("alice"));

        Object question = state("QuestionState");
        set(bob, "currentQuestion", question);
        set(bob, "score", 7D);
        BattleOnlineRoomDto sent = service.useSkill("GIFTS1", "alice", skill);
        assertEquals(Integer.valueOf(1), giftPlayer(sent, "alice").getRottenEggCount());
        assertNull(giftPlayer(sent, "alice").getRottenEggSplat());
        GiftDropGame.RottenEggSplat splat = giftPlayer(sent, "bob").getRottenEggSplat();
        assertEquals(3, splat.correctAnswersRemaining);
        assertEquals(splat.id, giftPlayer(service.getRoom("GIFTS1", "bob"), "bob").getRottenEggSplat().id);
        assertSame(question, get(bob, "currentQuestion"));
        assertEquals(7D, (Double) get(bob, "score"), 0D);
        assertEquals(0L, get(bob, "frozenUntil"));
        rejectedThrow(skill);
        assertEquals(1, pool.rottenEggCount("alice"));

        assertTrue(service.answer("GIFTS1", "alice", answerRequest()).isCorrect());
        assertEquals(3, pool.rottenEggSplat("bob").correctAnswersRemaining);

        BattleOnlineAnswerDto first = answerRequest(bob, 1L, "A");
        BattleOnlineAnswerResultDto firstResult = service.answer("GIFTS1", "bob", first);
        assertTrue(firstResult.isCorrect());
        GiftDropGame.RottenEggSplat afterFirst = giftPlayer(firstResult.getRoom(), "bob").getRottenEggSplat();
        assertEquals(splat.id, afterFirst.id);
        assertEquals(2, afterFirst.correctAnswersRemaining);
        BattleOnlineAnswerDto wrong = answerRequest(bob, 2L, "B");
        try {
            service.answer("GIFTS1", "bob", first);
            fail("A stale answer must not count again");
        } catch (BattleOnlineException expected) {
            assertEquals(2, pool.rottenEggSplat("bob").correctAnswersRemaining);
        }
        assertFalse(service.answer("GIFTS1", "bob", wrong).isCorrect());
        assertEquals(2, pool.rottenEggSplat("bob").correctAnswersRemaining);
        set(bob, "wrongAnswerPenaltyUntil", 0L);
        assertTrue(service.answer("GIFTS1", "bob", answerRequest(bob, 3L, "A")).isCorrect());
        assertEquals(1, pool.rottenEggSplat("bob").correctAnswersRemaining);
        BattleOnlineAnswerResultDto last = service.answer("GIFTS1", "bob", answerRequest(bob, 4L, "A"));
        assertTrue(last.isCorrect());
        assertNull(giftPlayer(last.getRoom(), "bob").getRottenEggSplat());
        assertNull(giftPlayer(service.getRoom("GIFTS1", "bob"), "bob").getRottenEggSplat());
        assertEquals(3, splat.correctAnswersRemaining); // Earlier snapshots remain immutable.
    }

    private BattleOnlinePlayerDto giftPlayer(BattleOnlineRoomDto snapshot, String username) {
        return snapshot.getPlayers().stream().filter(player -> username.equals(player.getUsername())).findFirst().get();
    }

    private void collectRottenEggs(int count) {
        set(room, "giftOpening", false);
        set(get(room, "settings"), "skillsEnabled", true);
        pool = new GiftDropGame(10, new Random() { public int nextInt(int bound) { return 0; } });
        set(room, "giftDrop", pool); set(alice, "giftCredits", count);
        for (int i = 0; i < count; i++) {
            service.claimGift("GIFTS1", "alice", request(pool.snapshot("alice").gifts.get(0).id));
        }
    }

    @Test @SuppressWarnings("unchecked") public void rottenEggsUseFourStablePrivateTargetsAndRejectOtherPlayers() throws Exception {
        Map<String,Object> players = (Map<String,Object>) get(room, "players");
        for (int i = 0; i < 8; i++) { players.put("opponent" + i, player("opponent" + i)); }
        collectRottenEggs(3);
        BattleOnlineRoomDto snapshot = service.getRoom("GIFTS1", "alice");
        List<String> targets = snapshot.getRottenEggTargetUsernames();
        assertEquals(4, targets.size()); assertEquals(4, new HashSet<>(targets).size());
        assertFalse(targets.contains("alice")); assertFalse(targets.contains("host"));
        assertEquals(targets, service.getRoom("GIFTS1", "alice").getRottenEggTargetUsernames());
        BattleOnlineRoomDto publicRoom = ReflectionTestUtils.invokeMethod(service, "snapshotLocked", room, (String) null);
        assertTrue(publicRoom.getRottenEggTargetUsernames().isEmpty());
        assertTrue(service.getRoom("GIFTS1", "bob").getRottenEggTargetUsernames().isEmpty());

        String unlisted = players.keySet().stream().filter(name -> !name.equals("alice") && !name.equals("host")
                && !targets.contains(name)).findFirst().get();
        BattleOnlineUseSkillDto skill = new BattleOnlineUseSkillDto(); skill.setSkillType("ROTTEN_EGG_THROW");
        skill.setTargetUsername(unlisted); rejectedThrow(skill);
        assertEquals(3, pool.rottenEggCount("alice"));
        assertEquals(targets, service.getRoom("GIFTS1", "alice").getRottenEggTargetUsernames());
        skill.setTargetUsername(targets.get(0));
        BattleOnlineRoomDto sent = service.useSkill("GIFTS1", "alice", skill);
        assertEquals(0, pool.rottenEggCount("alice")); assertTrue(sent.getRottenEggTargetUsernames().isEmpty());
        assertNotNull(giftPlayer(sent, targets.get(0)).getRottenEggSplat());
    }

    @Test @SuppressWarnings("unchecked") public void rottenEggTargetsRefillDisconnectedSlotsAndExcludeTeammates() throws Exception {
        Map<String,Object> players = (Map<String,Object>) get(room, "players");
        set(get(room, "settings"), "teamCount", 2); set(alice, "teamNumber", 1); set(bob, "teamNumber", 1);
        for (int i = 0; i < 7; i++) {
            Object opponent = player("opponent" + i); set(opponent, "teamNumber", 2); players.put("opponent" + i, opponent);
        }
        collectRottenEggs(6);
        List<String> original = service.getRoom("GIFTS1", "alice").getRottenEggTargetUsernames();
        assertEquals(4, original.size()); assertFalse(original.contains("bob"));
        set(players.get(original.get(0)), "connected", false);
        List<String> refilled = service.getRoom("GIFTS1", "alice").getRottenEggTargetUsernames();
        assertEquals(4, refilled.size()); assertFalse(refilled.contains(original.get(0)));
        assertTrue(refilled.containsAll(original.subList(1, original.size())));
        BattleOnlineUseSkillDto skill = new BattleOnlineUseSkillDto(); skill.setSkillType("ROTTEN_EGG_THROW");
        skill.setTargetUsername("bob"); rejectedThrow(skill); assertEquals(6, pool.rottenEggCount("alice"));
        skill.setTargetUsername(refilled.get(0));
        assertEquals(4, service.useSkill("GIFTS1", "alice", skill).getRottenEggTargetUsernames().size());
        assertEquals(3, pool.rottenEggCount("alice"));
    }

    private void rejectedThrow(BattleOnlineUseSkillDto skill) {
        try {
            service.useSkill("GIFTS1", "alice", skill);
            fail("Rotten egg throw must be rejected");
        } catch (BattleOnlineException expected) {
            // Failed attempts must not spend eggs.
        }
    }

    @Test public void perryHatScoresExactlyOnePointEvenForTheDoubleCarrierAndKeepsPrivateRewardsHidden() throws Exception {
        final int hatTicket = firstHatTicket();
        pool = new GiftDropGame(10000,new Random() { @Override public int nextInt(int bound) { return hatTicket; } });
        set(room,"giftDrop",pool);
        BattleOnlineRoomDto before = service.getRoom("GIFTS1","alice");
        String closedJson = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(before.getGiftDrop());
        assertFalse(closedJson.contains("Mũ Perry")); assertFalse(closedJson.contains("perry-hat.png"));
        assertFalse(closedJson.contains("rewardLevel")); assertFalse(closedJson.contains("points"));
        set(get(room,"settings"),"teamCount",2); set(get(room,"settings"),"doubleActionUsername","alice"); set(alice,"teamNumber",1);
        set(alice,"giftCredits",2); set(alice,"score",3.5D);
        String id = before.getGiftDrop().gifts.get(0).id;
        BattleOnlineGiftClaimResultDto result = service.claimGift("GIFTS1","alice",request(id));
        assertEquals(GiftDropGame.PERRY_HAT_LEVEL,result.getRewardLevel()); assertEquals(1D,result.getPoints(),0D);
        assertEquals(4.5D,(Double)get(alice,"score"),0D); assertEquals(1,get(alice,"giftCredits"));
        assertNull(result.getSkillType()); assertNull(result.getRoom().getPendingSkillType());
        assertEquals("Mũ Perry",result.getRewardLabel());
        assertEquals("assets/images/learning-pets/perry/perry-hat.png",result.getRewardImage());
        GiftDropGame.ClaimRecord claim = service.getRoom("GIFTS1","host").getGiftDrop().claims.get(0);
        assertEquals(GiftDropGame.PERRY_HAT_LEVEL,claim.rewardLevel); assertEquals(1D,claim.points,0D);
        assertEquals("alice",claim.username); assertEquals(result.getRewardLabel(),claim.rewardLabel);
        assertEquals(result.getRewardImage(),claim.rewardImage);
        rejected("alice",id); assertEquals(4.5D,(Double)get(alice,"score"),0D); assertEquals(1,get(alice,"giftCredits"));
    }

    @Test public void twoSimultaneousClaimsOfTheSameGiftHaveExactlyOneWinner() throws Exception {
        final String id=pool.snapshot("alice").gifts.get(0).id; set(alice,"giftCredits",1); set(bob,"giftCredits",1);
        final CountDownLatch go=new CountDownLatch(1); ExecutorService workers=Executors.newFixedThreadPool(2);
        List<Future<BattleOnlineGiftClaimResultDto>> results=new ArrayList<Future<BattleOnlineGiftClaimResultDto>>();
        try {
            for(final String name:Arrays.asList("alice","alice")) results.add(workers.submit(new Callable<BattleOnlineGiftClaimResultDto>() {
                public BattleOnlineGiftClaimResultDto call() throws Exception { go.await(); try { return service.claimGift("GIFTS1",name,request(id)); } catch(BattleOnlineException lost) { return null; } }
            }));
            go.countDown(); int winners=0; double points=0D;
            for(Future<BattleOnlineGiftClaimResultDto> result:results) { BattleOnlineGiftClaimResultDto reward=result.get(5,TimeUnit.SECONDS); if(reward!=null) { winners++; points=reward.getPoints(); } }
            assertEquals(1,winners); assertEquals(1,(Integer)get(alice,"giftCredits")+(Integer)get(bob,"giftCredits"));
            assertEquals(points,(Double)get(alice,"score")+(Double)get(bob,"score"),0D);
            assertEquals(1,pool.snapshot().claims.size());
        } finally { workers.shutdownNow(); }
    }

    @Test public void aClaimedHatProtectsOnlyItsOwnerAcrossReloadsAndCannotBeRefreshedByReplayingTheClaim() {
        final int[] ticket = {firstHatTicket()};
        pool = new GiftDropGame(10,new Random() { @Override public int nextInt(int bound) { return ticket[0]; } });
        set(room,"giftDrop",pool); set(alice,"giftCredits",3); set(bob,"giftCredits",3);
        String hatId = service.getRoom("GIFTS1","alice").getGiftDrop().gifts.get(0).id;
        ticket[0] = 0;
        long before = System.currentTimeMillis();
        BattleOnlineGiftClaimResultDto hat = service.claimGift("GIFTS1","alice",request(hatId));
        assertEquals(GiftDropGame.PERRY_HAT_LEVEL,hat.getRewardLevel());
        long endsAt = hat.getRoom().getGiftDrop().perryHatProtectionEndsAt;
        assertTrue(endsAt >= before + 15000L); assertTrue(endsAt <= System.currentTimeMillis() + 15000L);
        assertEquals(endsAt,service.getRoom("GIFTS1","alice").getGiftDrop().perryHatProtectionEndsAt);
        assertEquals(0L,service.getRoom("GIFTS1","bob").getGiftDrop().perryHatProtectionEndsAt);
        assertEquals(0L,service.getRoom("GIFTS1","host").getGiftDrop().perryHatProtectionEndsAt);
        rejected("alice",hatId); assertEquals(endsAt,service.getRoom("GIFTS1","alice").getGiftDrop().perryHatProtectionEndsAt);
        String aliceEgg = pool.snapshot("alice").gifts.get(pool.snapshot("alice").gifts.size()-1).id;
        assertNotEquals(GiftDropGame.ROTTEN_EGG_LEVEL,service.claimGift("GIFTS1","alice",request(aliceEgg)).getRewardLevel());
        String bobEgg = service.getRoom("GIFTS1","bob").getGiftDrop().gifts.get(0).id;
        assertEquals(GiftDropGame.ROTTEN_EGG_LEVEL,service.claimGift("GIFTS1","bob",request(bobEgg)).getRewardLevel());
    }

    @Test public void aHatReplacedByRoomLightningDoesNotGrantPersonalProtection() {
        final int ticket = firstHatTicket();
        pool = new GiftDropGame(10,new Random() { @Override public int nextInt(int bound) { return ticket; } });
        set(room,"giftDrop",pool); set(room,"giftOpening",false); set(alice,"giftCredits",2);
        long now = System.currentTimeMillis(); set(room,"matchEndsAt",now+300000L);
        set(room,"giftLightning",new GiftLightningGame(now-20000L,now+300000L,new Random() { @Override public int nextInt(int bound) { return 0; } }));
        String id = service.getRoom("GIFTS1","alice").getGiftDrop().gifts.get(0).id;
        BattleOnlineGiftClaimResultDto reward = service.claimGift("GIFTS1","alice",request(id));
        assertEquals(GiftDropGame.LIGHTNING_LEVEL,reward.getRewardLevel());
        assertEquals(0L,reward.getRoom().getGiftDrop().perryHatProtectionEndsAt);
    }

    @Test @SuppressWarnings("unchecked") public void settingsStartFinishAndRestartResetPoolAndApplySkillChoices() throws Exception {
        set(room,"status","LOBBY"); set(room,"giftDrop",null);
        BattleOnlineRoomSettingsDto config=new BattleOnlineRoomSettingsDto(); config.setMode("LUM_NGAY"); config.setGiftSpawnSeconds(0); config.setGiftBasePoints(20000); config.setSkillsEnabled(false);
        BattleOnlineRoomDto saved=service.updateSettings("GIFTS1","host",config);
        assertEquals("LUM_NGAY",saved.getSettings().getMode()); assertEquals(1,saved.getSettings().getGiftSpawnSeconds()); assertEquals(10000,saved.getSettings().getGiftBasePoints());
        Map<Long,Object> prepared=(Map<Long,Object>)get(room,"preparedQuestions");
        for(long id=1;id<=4;id++) {
            Object q=state("QuestionState"); set(q,"id",id); set(q,"question","q"+id); set(q,"correctKey","A"); set(q,"correctText","a"+id);
            List<Object> options=(List<Object>)get(q,"options");
            for(char key='A';key<='D';key++) { Object opt=state("OptionState"); set(opt,"key",String.valueOf(key)); set(opt,"text","answer"+key); options.add(opt); }
            prepared.put(id,q);
        }
        set(room,"allQuestionsLoaded",true); set(alice,"giftCredits",5);
        service.startMatch("GIFTS1","host"); BattleOnlineRoomDto playing=service.getRoom("GIFTS1","alice");
        assertNotNull(playing.getGiftDrop()); assertNotNull(playing.getCurrentQuestion()); assertEquals(Integer.valueOf(0),playing.getGiftCredits());
        assertEquals(3,playing.getGiftDrop().capacity); assertEquals(3,playing.getGiftDrop().gifts.size()); assertTrue(playing.getGiftDrop().claims.isEmpty());
        assertTrue(((List<?>)get(get(room,"giftDrop"),"skillTypes")).isEmpty());
        ReflectionTestUtils.invokeMethod(service,"finishMatchLocked",room);
        assertNull(service.restartMatch("GIFTS1","host").getGiftDrop()); assertEquals(0,get(alice,"giftCredits"));
        config.setSkillsEnabled(true); config.setDisabledSkillTypes(Arrays.asList("FREEZE","STEAL_SCORE"));
        service.updateSettings("GIFTS1","host",config); set(alice,"ready",true); set(bob,"ready",true); service.startMatch("GIFTS1","host");
        assertEquals(Arrays.asList("INVERT", BattleScoreRedistribution.SKILL_TYPE),get(get(room,"giftDrop"),"skillTypes"));
        assertTrue(((Map<?,?>)get(room,"countdownSkillPlan")).isEmpty());
    }

    @Test public void finishingQuestionsStartsAThreeMinuteFinalPoolAndLastClaimEndsEarly() {
        set(room,"videoSynchronized",true); set(alice,"giftCredits",2); set(bob,"giftCredits",1); set(room,"giftOpening",false);
        long before=System.currentTimeMillis(); ReflectionTestUtils.invokeMethod(service,"finishMatchLocked",room);
        BattleOnlineRoomDto aliceRoom=service.getRoom("GIFTS1","alice"), bobRoom=service.getRoom("GIFTS1","bob");
        assertEquals("PLAYING",aliceRoom.getStatus()); assertTrue(aliceRoom.isGiftOpening());
        assertTrue(aliceRoom.getGiftOpeningEndsAt()>=before+179000L); assertTrue(aliceRoom.getGiftOpeningEndsAt()<=before+181000L);
        assertEquals(5,aliceRoom.getGiftDrop().capacity); assertEquals(5,aliceRoom.getGiftDrop().gifts.size());
        assertEquals(4,bobRoom.getGiftDrop().capacity); assertEquals(4,bobRoom.getGiftDrop().gifts.size());

        service.claimGift("GIFTS1","alice",request(aliceRoom.getGiftDrop().gifts.get(0).id));
        aliceRoom=service.getRoom("GIFTS1","alice");
        service.claimGift("GIFTS1","alice",request(aliceRoom.getGiftDrop().gifts.get(0).id));
        assertEquals("PLAYING",service.getRoom("GIFTS1","bob").getStatus());
        bobRoom=service.getRoom("GIFTS1","bob");
        BattleOnlineGiftClaimResultDto last=service.claimGift("GIFTS1","bob",request(bobRoom.getGiftDrop().gifts.get(0).id));
        assertEquals("FINISHED",last.getRoom().getStatus()); assertFalse(last.getRoom().isGiftOpening());
    }

    @Test public void hostCanExtendOrFinishTheEggRound() {
        set(room,"videoSynchronized",true); set(alice,"giftCredits",1); set(room,"giftOpening",false);
        ReflectionTestUtils.invokeMethod(service,"finishMatchLocked",room);
        long first=service.getRoom("GIFTS1","host").getGiftOpeningEndsAt();
        BattleOnlineRoomDto extended=service.extendGiftOpening("GIFTS1","host");
        assertEquals(first+60000L,extended.getGiftOpeningEndsAt());
        ReflectionTestUtils.invokeMethod(service,"finishCountdownByTimer","GIFTS1",first);
        assertEquals("PLAYING",service.getRoom("GIFTS1","host").getStatus());
        try { service.extendGiftOpening("GIFTS1","alice"); fail("Only host may extend"); } catch(BattleOnlineException expected) {}
        assertEquals("FINISHED",service.finishGiftOpening("GIFTS1","host").getStatus());
    }
    @Test public void claimedDragonBallAwardsPointsOnceAndRestoresOnlyItsOwnersEffectOnReload() {
        pool = new GiftDropGame(10,new Random() { @Override public int nextInt(int bound) { return bound - 1; } });
        set(room,"giftDrop",pool); set(alice,"giftCredits",2); set(alice,"score",0D);
        String id = service.getRoom("GIFTS1","alice").getGiftDrop().gifts.get(0).id;
        BattleOnlineGiftClaimResultDto result = service.claimGift("GIFTS1","alice",request(id));
        assertEquals(1007,result.getRewardLevel()); assertEquals(70D,result.getPoints(),0D);
        assertEquals(70D,(Double)get(alice,"score"),0D); assertEquals(1,get(alice,"giftCredits"));
        GiftDropGame.Snapshot effect = result.getRoom().getGiftDrop();
        assertEquals(7,effect.dragonBallBoostStars); assertEquals("Son Goku Siêu Saiyan 4",effect.dragonBallBoostPetLabel);
        long duration = effect.dragonBallBoostEndsAt - result.getRoom().getServerTime();
        assertTrue(duration >= 19000L && duration <= 20000L);
        assertEquals(effect.dragonBallBoostEndsAt,service.getRoom("GIFTS1","alice").getGiftDrop().dragonBallBoostEndsAt);
        assertEquals(0L,service.getRoom("GIFTS1","bob").getGiftDrop().dragonBallBoostEndsAt);
        assertEquals(0L,service.getRoom("GIFTS1","host").getGiftDrop().dragonBallBoostEndsAt);
        rejected("alice",id);
        assertEquals(70D,(Double)get(alice,"score"),0D);
        assertEquals(effect.dragonBallBoostEndsAt,service.getRoom("GIFTS1","alice").getGiftDrop().dragonBallBoostEndsAt);
    }
}
