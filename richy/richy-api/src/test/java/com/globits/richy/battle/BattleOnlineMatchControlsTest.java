package com.globits.richy.battle;

import com.globits.richy.dto.*;
import com.globits.richy.service.BattleOnlineException;
import com.globits.richy.service.impl.BattleOnlineServiceImpl;
import java.lang.reflect.Constructor;
import java.util.*;
import org.junit.*;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

public class BattleOnlineMatchControlsTest {
    @Test @SuppressWarnings("unchecked") public void creatingARoomDefaultsHostToSpectatorWhileExplicitParticipationSurvivesRejoining() throws Exception {
        setup("CLASSIC",false);
        java.util.concurrent.ScheduledExecutorService scheduler = mock(java.util.concurrent.ScheduledExecutorService.class);
        doReturn(mock(java.util.concurrent.ScheduledFuture.class)).when(scheduler).schedule(
                any(Runnable.class),anyLong(),any(java.util.concurrent.TimeUnit.class));
        set(service,"scheduler",scheduler);
        javax.persistence.EntityManager em = mock(javax.persistence.EntityManager.class);
        javax.persistence.Query identity = mock(javax.persistence.Query.class), roles = mock(javax.persistence.Query.class);
        when(em.createQuery(anyString())).thenAnswer(call -> ((String)call.getArguments()[0]).contains("join u.roles") ? roles : identity);
        when(identity.getResultList()).thenReturn(Collections.singletonList(new Object[]{42L,"Host","Teacher","Host Teacher",0L,"MAM_HOC"}));
        when(roles.getResultList()).thenReturn(Collections.emptyList()); set(service,"entityManager",em);
        BattleOnlineCreateRoomDto request = new BattleOnlineCreateRoomDto();
        request.setTopicIds(Collections.singletonList(1L)); request.setTopicNames(Collections.singletonList("Vocabulary"));
        BattleOnlineRoomDto created = service.createRoom("teacher",request);
        BattleOnlinePlayerDto host = created.getPlayers().stream().filter(p -> "teacher".equals(p.getUsername())).findFirst().get();
        assertTrue(host.isHost()); assertTrue(host.isSpectator()); assertTrue(host.isReady()); assertEquals(0,host.getTeamNumber());
        Object createdRoom = ((Map<String,Object>)get(service,"rooms")).get(created.getCode());
        Object settings = get(createdRoom,"settings"); set(settings,"teamCount",2);
        BattleOnlinePlayerDto student = service.joinRoom(created.getCode(),"student").getPlayers().stream()
                .filter(p -> "student".equals(p.getUsername())).findFirst().get();
        assertFalse(student.isSpectator()); assertTrue(student.isReady());
        for (String mode : MODES) {
            set(settings,"mode",mode);
            BattleOnlineRoomDto rejoined = service.joinRoom(created.getCode(),"teacher");
            assertTrue(mode,rejoined.getPlayers().stream().filter(p -> "teacher".equals(p.getUsername())).findFirst().get().isSpectator());
            if ("DEMON_DEFENSE".equals(mode)) {
                rejected(() -> service.setSpectator(created.getCode(),"teacher",false));
            } else {
                service.setSpectator(created.getCode(),"teacher",false);
                BattleOnlinePlayerDto participating = service.joinRoom(created.getCode(),"teacher").getPlayers().stream()
                        .filter(p -> "teacher".equals(p.getUsername())).findFirst().get();
                assertFalse(mode,participating.isSpectator()); assertTrue(participating.getTeamNumber() >= 1);
                service.setSpectator(created.getCode(),"teacher",true);
            }
        }
    }

    @Test public void aNewHostInTheLobbyDefaultsToSpectatorWithoutChangingTheOtherPlayers() throws Exception {
        for (String mode : MODES) {
            setup(mode,false); set(room,"status","LOBBY");
            service.leaveRoom("CONTROL1","host");
            assertEquals(mode,"alice",get(room,"hostUsername"));
            assertTrue(mode,(Boolean)get(alice,"host")); assertTrue(mode,(Boolean)get(alice,"spectator"));
            assertTrue(mode,(Boolean)get(alice,"ready")); assertEquals(mode,0,get(alice,"teamNumber"));
            assertFalse(mode,(Boolean)get(bob,"host")); assertFalse(mode,(Boolean)get(bob,"spectator"));
            assertEquals(mode,2,get(bob,"teamNumber"));
        }
    }

    @Test @SuppressWarnings("unchecked") public void manualClassicPublishesEachChosenAnswerOnlyDuringReviewAndClearsItForTheNextQuestion() throws Exception {
        setup("CLASSIC",false);
        Object aOption=state("OptionState"),bOption=state("OptionState");
        set(aOption,"key","A");set(aOption,"text","hello");set(bOption,"key","B");set(bOption,"text","goodbye");
        ((List<Object>)get(question,"options")).addAll(Arrays.asList(aOption,bOption));
        Map<String,Object> players=(Map<String,Object>)get(room,"players");players.put("carol",player("carol",false,1));
        Object second=state("QuestionState");set(second,"id",8L);set(second,"question","second");set(second,"correctKey","A");set(second,"correctText","next");
        ((List<Object>)get(room,"classicQuestions")).add(second);
        BattleOnlineAnswerDto a=new BattleOnlineAnswerDto();a.setQuestionId(7L);a.setQuestionSequence(1L);a.setAnswerKey("A");
        service.answer("CONTROL1","alice",a);
        assertTrue(service.getRoom("CONTROL1","host").getClassicStudentAnswers().isEmpty());
        service.setClassicAutoAdvance("CONTROL1","host",false);
        BattleOnlineAnswerDto b=new BattleOnlineAnswerDto();b.setQuestionId(7L);b.setQuestionSequence(1L);b.setAnswerKey("B");
        service.answer("CONTROL1","bob",b);rejected(()->service.answer("CONTROL1","alice",b));
        BattleOnlineRoomDto publicBefore=ReflectionTestUtils.invokeMethod(service,"snapshotLocked",room,(String)null);
        assertTrue(publicBefore.getClassicStudentAnswers().isEmpty());
        long deadline=System.currentTimeMillis()-1L;set(room,"questionEndsAt",deadline);
        ReflectionTestUtils.invokeMethod(service,"advanceClassicQuestion","CONTROL1",0);
        BattleOnlineRoomDto review=service.getRoom("CONTROL1","alice");
        List<BattleOnlineClassicAnswerDto> rows=review.getClassicStudentAnswers();assertEquals(3,rows.size());
        BattleOnlineClassicAnswerDto aliceRow=rows.stream().filter(r->"alice".equals(r.getUsername())).findFirst().get();
        BattleOnlineClassicAnswerDto bobRow=rows.stream().filter(r->"bob".equals(r.getUsername())).findFirst().get();
        BattleOnlineClassicAnswerDto carolRow=rows.stream().filter(r->"carol".equals(r.getUsername())).findFirst().get();
        assertEquals("A. hello",aliceRow.getAnswer());assertTrue(aliceRow.isAnswered());assertTrue(aliceRow.isCorrect());
        assertEquals("B. goodbye",bobRow.getAnswer());assertTrue(bobRow.isAnswered());assertFalse(bobRow.isCorrect());
        assertFalse(carolRow.isAnswered());assertFalse(carolRow.isCorrect());assertEquals("",carolRow.getAnswer());
        assertFalse(rows.stream().anyMatch(r->"host".equals(r.getUsername())));
        assertEquals(review.getPlayers().stream().filter(p->!p.isSpectator()).map(BattleOnlinePlayerDto::getUsername).collect(java.util.stream.Collectors.toList()),
                rows.stream().map(BattleOnlineClassicAnswerDto::getUsername).collect(java.util.stream.Collectors.toList()));
        BattleOnlineRoomDto publicReview=ReflectionTestUtils.invokeMethod(service,"snapshotLocked",room,(String)null);
        assertEquals(3,publicReview.getClassicStudentAnswers().size());
        rejected(()->service.answer("CONTROL1","bob",a));
        assertTrue(service.nextClassicQuestion("CONTROL1","host",1L,deadline).getClassicStudentAnswers().isEmpty());
        assertTrue(((Map<?,?>)get(room,"currentClassicAnswers")).isEmpty());
        set(room,"questionEndsAt",System.currentTimeMillis()-1L);ReflectionTestUtils.invokeMethod(service,"advanceClassicQuestion","CONTROL1",1);
        assertTrue(service.getRoom("CONTROL1","host").getClassicStudentAnswers().stream().noneMatch(BattleOnlineClassicAnswerDto::isAnswered));
        set(room,"classicAutoAdvance",true);assertTrue(service.getRoom("CONTROL1","host").getClassicStudentAnswers().isEmpty());
    }
    @Test @SuppressWarnings("unchecked") public void manualClassicRevealsAfterBothSubmissionsAndWaitsForHostNext() throws Exception {
        setup("CLASSIC", false);
        Object second=state("QuestionState");set(second,"id",8L);set(second,"question","next");set(second,"correctKey","A");set(second,"correctText","next");
        ((List<Object>)get(room,"classicQuestions")).add(second);
        assertTrue(service.getRoom("CONTROL1","alice").isClassicAutoAdvance());
        rejected(()->service.setClassicAutoAdvance("CONTROL1","alice",false));
        BattleOnlineRoomDto manual=service.setClassicAutoAdvance("CONTROL1","host",false);
        assertFalse(manual.isClassicAutoAdvance());assertNull(manual.getClassicCorrectAnswer());
        BattleOnlineAnswerDto a=new BattleOnlineAnswerDto();a.setQuestionId(7L);a.setQuestionSequence(1L);a.setAnswerKey("A");
        service.answer("CONTROL1","alice",a);
        assertEquals(1,service.getRoom("CONTROL1","alice").getCurrentQuestionIndex());
        assertFalse(service.getRoom("CONTROL1","alice").isClassicAnswerRevealed());
        long originalDeadline = manual.getQuestionEndsAt();
        rejected(()->service.nextClassicQuestion("CONTROL1","host",1L,originalDeadline));
        BattleOnlineAnswerDto b=new BattleOnlineAnswerDto();b.setQuestionId(7L);b.setQuestionSequence(1L);b.setAnswerKey("B");
        assertFalse(service.answer("CONTROL1","bob",b).isCorrect());
        BattleOnlineRoomDto review=service.getRoom("CONTROL1","alice");
        assertTrue(review.isClassicAnswerRevealed());assertEquals("hello",review.getClassicCorrectAnswer());assertEquals("PLAYING",review.getStatus());
        long closedAt = review.getQuestionEndsAt();
        assertTrue(closedAt < originalDeadline);
        assertEquals(1,review.getCurrentQuestionIndex());
        ReflectionTestUtils.invokeMethod(service,"advanceClassicQuestion","CONTROL1",0);
        rejected(()->service.answer("CONTROL1","alice",a));
        rejected(()->service.extendMatchTime("CONTROL1","host"));
        rejected(()->service.nextClassicQuestion("CONTROL1","alice",1L,closedAt));
        rejected(()->service.nextClassicQuestion("CONTROL1","host",1L,originalDeadline));
        BattleOnlineRoomDto next=service.nextClassicQuestion("CONTROL1","host",1L,closedAt);
        assertEquals(2,next.getCurrentQuestionIndex());assertFalse(next.isClassicAnswerRevealed());assertNull(next.getClassicCorrectAnswer());
        rejected(()->service.nextClassicQuestion("CONTROL1","host",1L,closedAt));
        long lastExpired=System.currentTimeMillis()-1L;set(room,"questionEndsAt",lastExpired);
        ReflectionTestUtils.invokeMethod(service,"advanceClassicQuestion","CONTROL1",1);
        assertEquals("FINISHED",service.nextClassicQuestion("CONTROL1","host",2L,lastExpired).getStatus());
    }

    @Test public void classicAutoKeepsOldEarlyAdvanceAndCanBeRestoredWhileShowingTheAnswer() throws Exception {
        setup("CLASSIC",false);set(alice,"answeredClassicIndex",0);set(bob,"answeredClassicIndex",0);
        ReflectionTestUtils.invokeMethod(service,"advanceClassicQuestion","CONTROL1",0);
        assertEquals("FINISHED",get(room,"status"));
        setup("CLASSIC",false);service.setClassicAutoAdvance("CONTROL1","host",false);
        set(room,"questionEndsAt",System.currentTimeMillis()-1L);ReflectionTestUtils.invokeMethod(service,"advanceClassicQuestion","CONTROL1",0);
        int wrong=(Integer)get(alice,"wrongCount");ReflectionTestUtils.invokeMethod(service,"advanceClassicQuestion","CONTROL1",0);
        assertEquals(wrong,get(alice,"wrongCount"));
        assertEquals("FINISHED",service.setClassicAutoAdvance("CONTROL1","host",true).getStatus());
        setup("COUNTDOWN",false);rejected(()->service.setClassicAutoAdvance("CONTROL1","host",false));
    }

    @Test public void classicFindMistakesGradesTheLastTimedSubmissionBeforeRevealingOrAdvancing() throws Exception {
        for (boolean autoAdvance : new boolean[]{false, true}) {
            setup("CLASSIC", false);
            BattleExerciseQuestions.Turn turn = BattleExerciseQuestions.fromTest(BattleExerciseQuestionsTest.findMistakesTest()).get(0);
            set(question, "exercise", turn);
            service.setClassicAutoAdvance("CONTROL1", "host", autoAdvance);
            BattleOnlineAnswerDto answer = new BattleOnlineAnswerDto();
            answer.setQuestionId(7L);
            answer.setQuestionSequence(1L);
            answer.setExerciseAnswers(Collections.singletonMap(turn.content.items.get(0).id, Collections.singletonList("2|went")));
            service.answer("CONTROL1", "alice", answer);
            set(room, "questionEndsAt", System.currentTimeMillis() - 25L);
            ReflectionTestUtils.invokeMethod(service, "advanceClassicQuestion", "CONTROL1", 0);
            assertFalse(service.getRoom("CONTROL1", "host").isClassicAnswerRevealed());
            rejected(() -> service.answer("CONTROL1", "bob", answer));

            answer.setAutoSubmitted(true);
            BattleOnlineAnswerResultDto result = service.answer("CONTROL1", "bob", answer);
            assertEquals(Integer.valueOf(1), result.getFindMistakesCorrect());
            assertFalse(result.isCorrect());
            if (autoAdvance) {
                ReflectionTestUtils.invokeMethod(service, "advanceClassicQuestion", "CONTROL1", 0);
                assertEquals("FINISHED", service.getRoom("CONTROL1", "host").getStatus());
            } else {
                BattleOnlineRoomDto review = service.getRoom("CONTROL1", "host");
                assertTrue(review.isClassicAnswerRevealed());
                assertTrue(review.getClassicCorrectAnswer().contains("went"));
                assertEquals(1, review.getCurrentQuestionIndex());
            }
        }
    }

    @Test public void aTimedIndividualExerciseScoresOnceWithoutAssigningANewQuestion() throws Exception {
        for (String mode : new String[]{"COUNTDOWN", "MONEY_BEG", "ESCAPE_DUMB_DEMON", "DEMON_DEFENSE", "LUM_NGAY"}) {
            setup(mode, false);
            set(get(room, "settings"), "questionSource", "COMPREHENSIVE");
            BattleExerciseQuestions.Turn turn = BattleExerciseQuestions.fromTest(BattleExerciseQuestionsTest.findMistakesTest()).get(0);
            set(question, "exercise", turn);
            BattleOnlineAnswerDto answer = new BattleOnlineAnswerDto();
            answer.setQuestionId(7L);
            answer.setQuestionSequence(1L);
            answer.setExerciseAnswers(Collections.singletonMap(turn.content.items.get(0).id, Collections.singletonList("2|went")));
            set(room, "matchEndsAt", System.currentTimeMillis() - 25L);
            rejected(() -> service.answer("CONTROL1", "alice", answer));
            answer.setAutoSubmitted(true);
            assertEquals(mode, Integer.valueOf(1), service.answer("CONTROL1", "alice", answer).getFindMistakesCorrect());
            assertNull(mode, get(alice, "currentQuestion"));
            assertNull(mode, service.getRoom("CONTROL1", "alice").getCurrentQuestion());
            rejected(() -> service.answer("CONTROL1", "alice", answer));
            set(room, "matchEndsAt", System.currentTimeMillis() - 2000L);
            rejected(() -> service.answer("CONTROL1", "bob", answer));
        }
    }
    @Test public void playersStayAutomaticallyReadyOnJoinReconnectAndReplayInEveryMode() throws Exception {
        for (String mode : MODES) {
            setup(mode, false); set(room, "status", "LOBBY");
            javax.persistence.EntityManager em = mock(javax.persistence.EntityManager.class);
            javax.persistence.Query identity = mock(javax.persistence.Query.class), roles = mock(javax.persistence.Query.class);
            when(em.createQuery(anyString())).thenAnswer(call -> ((String)call.getArguments()[0]).contains("join u.roles") ? roles : identity);
            when(identity.getResultList()).thenReturn(Collections.singletonList(new Object[]{4L,"New","Player","New Player",0L,"MAM_HOC"}));
            when(roles.getResultList()).thenReturn(Collections.emptyList()); set(service, "entityManager", em);
            BattleOnlineRoomDto joined = service.joinRoom("CONTROL1", "newbie");
            BattleOnlinePlayerDto player = joined.getPlayers().stream().filter(p -> "newbie".equals(p.getUsername())).findFirst().get();
            assertTrue(mode, player.isReady()); assertTrue(player.isConnected()); assertFalse(player.isSpectator());
            assertTrue(player.getTeamNumber() >= 1 && player.getTeamNumber() <= 2);
            BattleOnlineRoomDto legacyReady = service.setReady("CONTROL1", "newbie", false);
            assertTrue(mode, legacyReady.getPlayers().stream().filter(p -> "newbie".equals(p.getUsername())).findFirst().get().isReady());
            BattleOnlineRoomDto rejoined = service.joinRoom("CONTROL1", "newbie");
            assertTrue(mode, rejoined.getPlayers().stream().filter(p -> "newbie".equals(p.getUsername())).findFirst().get().isReady());

            set(room, "status", "FINISHED"); set(room, "allQuestionsLoaded", true);
            BattleOnlineRoomDto replay = service.restartMatch("CONTROL1", "host");
            assertEquals("LOBBY", replay.getStatus());
            assertTrue(mode, replay.getPlayers().stream().filter(p -> !p.isSpectator()).allMatch(BattleOnlinePlayerDto::isReady));
        }
    }
    private BattleOnlineServiceImpl service;
    private Object room, alice, bob, question;
    private static final String[] MODES = {"CLASSIC", "GUESS_WORD", "COUNTDOWN", "MONEY_BEG", "ESCAPE_DUMB_DEMON", "DEMON_DEFENSE", "LUM_NGAY"};
    private Object state(String name) throws Exception {
        Constructor<?> c = Class.forName(BattleOnlineServiceImpl.class.getName() + "$" + name).getDeclaredConstructor();
        c.setAccessible(true); return c.newInstance();
    }
    private void set(Object o, String name, Object value) { ReflectionTestUtils.setField(o, name, value); }
    private Object get(Object o, String name) { return ReflectionTestUtils.getField(o, name); }
    private Object player(String name, boolean spectator, int team) throws Exception {
        Object p = state("PlayerState"); set(p, "username", name); set(p, "displayName", name);
        set(p, "connected", true); set(p, "ready", true); set(p, "spectator", spectator); set(p, "teamNumber", team); return p;
    }
    @SuppressWarnings("unchecked") private void setup(String mode, boolean video) throws Exception {
        if (service != null) { service.destroy(); }
        service = new BattleOnlineServiceImpl(); set(service, "messagingTemplate", mock(SimpMessagingTemplate.class));
        room = state("RoomState"); set(room, "code", "CONTROL1"); set(room, "hostUsername", "host"); set(room, "status", "PLAYING");
        Object settings = get(room, "settings"); set(settings, "mode", mode); set(settings, "skillsEnabled", false);
        set(settings, "teamCount", 2); set(settings, "questionCount", 1);
        alice = player("alice", false, 1); bob = player("bob", false, 2);
        Object host = player("host", true, 0); set(host, "host", true);
        Map<String, Object> players = (Map<String, Object>) get(room, "players");
        players.put("host", host); players.put("alice", alice); players.put("bob", bob);
        question = state("QuestionState"); set(question, "id", 7L); set(question, "question", "xin chào");
        set(question, "correctText", "hello"); set(question, "correctKey", "A");
        ((List<Object>) get(room, "classicQuestions")).add(question);
        ((Map<Long, Object>) get(room, "preparedQuestions")).put(7L, question);
        ((List<Long>) get(room, "countdownQuestionIds")).add(7L);
        set(room, "classicQuestionIndex", 0); set(room, "allQuestionsLoaded", true); set(room, "guessPhase", "QUESTION");
        set(room, "questionEndsAt", System.currentTimeMillis() + 30000L);
        set(room, "matchEndsAt", video ? Long.MAX_VALUE : System.currentTimeMillis() + 120000L);
        set(room, "videoSynchronized", video); set(room, "videoPhase", video ? "ANSWERING" : null);
        set(alice, "currentQuestion", question); set(alice, "currentQuestionSequence", 1L); set(alice, "score", 10D);
        set(bob, "currentQuestion", question); set(bob, "currentQuestionSequence", 1L);
        if ("LUM_NGAY".equals(mode)) { set(room, "giftDrop", new GiftDropGame(10, new Random(1))); }
        if ("DEMON_DEFENSE".equals(mode)) {
            Map<Integer, Integer> teams = new LinkedHashMap<Integer, Integer>(); teams.put(1, 1); teams.put(2, 1);
            set(room, "demonDefense", new DemonDefenseGame(System.currentTimeMillis(), teams));
        }
        ((Map<String, Object>) get(service, "rooms")).put("CONTROL1", room);
    }
    @After public void cleanup() { if (service != null) { service.destroy(); } }
    private void rejected(Runnable action) { try { action.run(); fail("Must reject"); } catch (BattleOnlineException expected) {} }

    @Test @SuppressWarnings("unchecked") public void countdownModesPlanRedistributionFromTheirDefaultFreezeCount() throws Exception {
        for (String mode : Arrays.asList("COUNTDOWN", "MONEY_BEG", "ESCAPE_DUMB_DEMON", "DEMON_DEFENSE")) {
            setup(mode, false);
            Object settings = get(room, "settings");
            set(settings, "skillsEnabled", true);
            List<Long> questionIds = (List<Long>) get(room, "countdownQuestionIds");
            for (long id = 8; id < 207; id++) { questionIds.add(id); }
            set(service, "random", new Random(1L));
            ReflectionTestUtils.invokeMethod(service, "buildCountdownSkillPlanLocked", room);
            Map<Integer, String> plan = (Map<Integer, String>) get(room, "countdownSkillPlan");
            int freezes = Collections.frequency(plan.values(), "FREEZE");
            int redistributions = Collections.frequency(plan.values(), BattleScoreRedistribution.SKILL_TYPE);
            assertTrue(mode, redistributions > 0);
            assertEquals(mode, freezes * 0.49D, redistributions, 1D);
            set(settings, "disabledSkillTypes", Collections.singletonList("FREEZE"));
            set(service, "random", new Random(1L));
            ReflectionTestUtils.invokeMethod(service, "buildCountdownSkillPlanLocked", room);
            assertFalse(mode, plan.containsValue("FREEZE"));
            int withoutFreeze = Collections.frequency(plan.values(), BattleScoreRedistribution.SKILL_TYPE);
            assertTrue(mode, withoutFreeze > 0);
            assertEquals(mode, freezes * 0.49D, withoutFreeze, 1D);

            set(settings, "disabledSkillTypes", Collections.singletonList(BattleScoreRedistribution.SKILL_TYPE));
            ReflectionTestUtils.invokeMethod(service, "buildCountdownSkillPlanLocked", room);
            assertFalse(mode, plan.containsValue(BattleScoreRedistribution.SKILL_TYPE));
            assertTrue(mode, plan.containsValue("FREEZE"));
        }
    }

    @Test public void aCorrectCountdownAnswerWaitsForSelectionBeforeSendingTheNextQuestion() throws Exception {
        setup("COUNTDOWN", false);
        Object settings = get(room, "settings");
        set(settings, "skillsEnabled", true);
        set(settings, "teamCount", 0);
        set(alice, "score", 120D); set(bob, "score", 10D);
        set(bob, "currentSkillType", BattleScoreRedistribution.SKILL_TYPE);
        BattleOnlineAnswerDto answer = new BattleOnlineAnswerDto();
        answer.setQuestionId(7L); answer.setQuestionSequence(1L); answer.setAnswerKey("A");
        BattleOnlineAnswerResultDto result = service.answer("CONTROL1", "bob", answer);
        assertTrue(result.isCorrect());
        assertEquals(120D, (Double) get(alice, "score"), 0D);
        assertEquals(11D, (Double) get(bob, "score"), 0D);
        assertEquals(11D, result.getScore(), 0D);
        assertEquals(BattleScoreRedistribution.SKILL_TYPE, result.getRoom().getPendingSkillType());
        assertNull(result.getRoom().getCurrentQuestion());

        BattleOnlineUseSkillDto use = new BattleOnlineUseSkillDto();
        use.setSkillType(BattleScoreRedistribution.SKILL_TYPE);
        use.setEggId(result.getRoom().getRedistributionChoice().eggId);
        use.setSourceUsername("alice"); use.setTargetUsername("bob");
        BattleOnlineRoomDto next = service.useSkill("CONTROL1", "bob", use);
        assertEquals(114D, (Double) get(alice, "score"), 0D);
        assertEquals(17D, (Double) get(bob, "score"), 0D);
        assertNull(next.getPendingSkillType());
        assertNotNull(next.getCurrentQuestion());
        assertEquals(BattleScoreRedistribution.SKILL_TYPE, next.getRecentEvents().get(0).getType());
    }

    @Test public void sharedQuestionsAddTenSecondsAndMatchClocksAddOneMinuteWithoutResettingProgress() throws Exception {
        for (String mode : MODES) {
            setup(mode, false);
            long questionEnd = (Long) get(room, "questionEndsAt"), matchEnd = (Long) get(room, "matchEndsAt");
            BattleOnlineRoomDto updated = service.extendMatchTime("CONTROL1", "host");
            boolean shared = "CLASSIC".equals(mode) || "GUESS_WORD".equals(mode);
            assertEquals(mode, questionEnd + (shared ? 10000L : 0L), updated.getQuestionEndsAt());
            assertEquals(mode, matchEnd + (shared ? 0L : 60000L), updated.getMatchEndsAt());
            assertEquals(10D, (Double) get(alice, "score"), 0D); assertEquals(1L, get(alice, "currentQuestionSequence"));
            if (shared) { ReflectionTestUtils.invokeMethod(service, "advanceClassicQuestion", "CONTROL1", 0); }
            else { ReflectionTestUtils.invokeMethod(service, "finishCountdownByTimer", "CONTROL1", matchEnd); }
            assertEquals("PLAYING", get(room, "status")); assertEquals(0, get(room, "classicQuestionIndex"));
        }
    }

    @Test public void videoExtensionsAndPausedAnswersWorkInEveryMode() throws Exception {
        for (String mode : MODES) {
            setup(mode, true);
            long first = (Long) get(room, "questionEndsAt");
            assertEquals(first + 10000L, service.extendMatchTime("CONTROL1", "host").getQuestionEndsAt());
            BattleOnlineTimerControlDto pause = new BattleOnlineTimerControlDto(); pause.setPaused(true);
            BattleOnlineRoomDto paused = service.controlQuestionTimer("CONTROL1", "host", pause);
            BattleOnlineRoomDto extended = service.extendMatchTime("CONTROL1", "host");
            assertTrue(extended.isQuestionTimerPaused()); assertEquals(0L, extended.getQuestionEndsAt());
            assertEquals(paused.getQuestionTimerRemainingMillis() + 10000L, extended.getQuestionTimerRemainingMillis());
            BattleOnlineAnswerDto answer = new BattleOnlineAnswerDto(); answer.setQuestionId(7L); answer.setQuestionSequence(1L);
            answer.setAnswerKey("A"); answer.setAnswerText("hello");
            assertTrue(mode, service.answer("CONTROL1", "alice", answer).isCorrect());
        }
    }

    @Test public void onlyHostCanControlAnActiveMatchAndVideoNeedsAnOpenQuestionForExtraTime() throws Exception {
        setup("COUNTDOWN", false);
        rejected(() -> service.extendMatchTime("CONTROL1", "alice")); rejected(() -> service.finishMatch("CONTROL1", "alice"));
        set(room, "status", "LOBBY"); rejected(() -> service.finishMatch("CONTROL1", "host"));
        set(room, "status", "FINISHED"); rejected(() -> service.extendMatchTime("CONTROL1", "host"));
        setup("GUESS_WORD", false); set(room, "guessPhase", "WAITING_HOST"); rejected(() -> service.extendMatchTime("CONTROL1", "host"));
        setup("COUNTDOWN", true); set(room, "videoPhase", "WATCHING"); rejected(() -> service.extendMatchTime("CONTROL1", "host"));
        assertEquals("FINISHED", service.finishMatch("CONTROL1", "host").getStatus());
    }

    @Test public void hostCanFinishEveryModeAndEggsKeepTheirFinalStageWithOrWithoutVideo() throws Exception {
        for (boolean video : new boolean[]{false, true}) {
            for (String mode : MODES) {
                setup(mode, video); set(alice, "giftCredits", 2);
                long before = System.currentTimeMillis();
                BattleOnlineRoomDto result = service.finishMatch("CONTROL1", "host");
                if ("LUM_NGAY".equals(mode)) {
                    assertEquals("PLAYING", result.getStatus()); assertTrue(result.isGiftOpening());
                    assertTrue(result.getGiftOpeningEndsAt() >= before + 180000L);
                    assertTrue(result.getGiftOpeningEndsAt() <= System.currentTimeMillis() + 180000L);
                    BattleOnlineRoomDto own = service.getRoom("CONTROL1", "alice");
                    assertNull(own.getCurrentQuestion()); assertEquals(Integer.valueOf(2), own.getGiftCredits());
                    assertEquals(5, own.getGiftDrop().gifts.size()); assertFalse((Boolean) get(room, "battleResultsSaved"));
                    long first = own.getGiftOpeningEndsAt();
                    assertEquals(first + 60000L, service.extendMatchTime("CONTROL1", "host").getGiftOpeningEndsAt());
                    ReflectionTestUtils.invokeMethod(service, "finishCountdownByTimer", "CONTROL1", first);
                    assertEquals("PLAYING", get(room, "status"));
                    assertEquals("FINISHED", service.finishMatch("CONTROL1", "host").getStatus());
                } else { assertEquals(mode, "FINISHED", result.getStatus()); }
            }
        }
    }

    @Test public void nonVideoTimerAlsoStartsFinalEggsAndLastClaimFinishesWithTheAwardedScore() throws Exception {
        setup("LUM_NGAY", false); set(alice, "giftCredits", 1);
        ReflectionTestUtils.invokeMethod(service, "finishCountdownByTimer", "CONTROL1", get(room, "matchEndsAt"));
        BattleOnlineRoomDto own = service.getRoom("CONTROL1", "alice");
        assertTrue(own.isGiftOpening()); assertNull(own.getCurrentQuestion());
        BattleOnlineGiftClaimDto claim = new BattleOnlineGiftClaimDto(); claim.setGiftId(own.getGiftDrop().gifts.get(0).id);
        BattleOnlineGiftClaimResultDto reward = service.claimGift("CONTROL1", "alice", claim);
        assertTrue(reward.getPoints() > 0D); assertEquals(10D + reward.getPoints(), (Double) get(alice, "score"), 0D);
        assertEquals("FINISHED", reward.getRoom().getStatus()); assertTrue((Boolean) get(room, "battleResultsSaved"));
        rejected(() -> service.answer("CONTROL1", "alice", new BattleOnlineAnswerDto()));
    }
}
