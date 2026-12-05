package com.globits.richy.dto;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.globits.richy.battle.DemonDefenseGame;
import com.globits.richy.battle.GiftDropGame;
import com.globits.richy.battle.GiftLightningGame;

public class BattleOnlineRoomDto implements Serializable {
    private static final long serialVersionUID = 1L;

    public static class RedistributionChoice implements Serializable {
        private static final long serialVersionUID = 1L;
        public final String eggId;
        public final Map<String, Integer> donors;
        public final List<String> donorOrder, recipients;
        public final Map<String, String> playerNames;

        public RedistributionChoice(String eggId, Map<String, Integer> donors, List<String> recipients,
                Map<String, String> playerNames) {
            this.eggId = eggId;
            this.donors = donors;
            this.donorOrder = new ArrayList<>(donors.keySet());
            this.recipients = recipients;
            this.playerNames = playerNames;
        }
    }

    private RedistributionChoice redistributionChoice;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public RedistributionChoice getRedistributionChoice() { return redistributionChoice; }
    public void setRedistributionChoice(RedistributionChoice choice) { redistributionChoice = choice; }

    private String code;
    private String status;
    private String hostUsername;
    private boolean adminTerminated;
    public boolean isAdminTerminated() { return adminTerminated; }
    public void setAdminTerminated(boolean value) { adminTerminated = value; }
    private BattleOnlineVideoReviewDto videoReview;
    public BattleOnlineVideoReviewDto getVideoReview() { return videoReview; }
    public void setVideoReview(BattleOnlineVideoReviewDto value) { videoReview = value; }
    private boolean classicAutoAdvance = true, classicAnswerRevealed;
    private String classicCorrectAnswer;
    private List<BattleOnlineClassicAnswerDto> classicStudentAnswers = new ArrayList<BattleOnlineClassicAnswerDto>();
    public List<BattleOnlineClassicAnswerDto> getClassicStudentAnswers() { return classicStudentAnswers; }
    public void setClassicStudentAnswers(List<BattleOnlineClassicAnswerDto> value) { classicStudentAnswers = value; }
    public boolean isClassicAutoAdvance() { return classicAutoAdvance; }
    public void setClassicAutoAdvance(boolean value) { classicAutoAdvance = value; }
    public boolean isClassicAnswerRevealed() { return classicAnswerRevealed; }
    public void setClassicAnswerRevealed(boolean value) { classicAnswerRevealed = value; }
    public String getClassicCorrectAnswer() { return classicCorrectAnswer; }
    public void setClassicCorrectAnswer(String value) { classicCorrectAnswer = value; }

    private List<BattleOnlinePlayerDto> players =
            new ArrayList<BattleOnlinePlayerDto>();

    private BattleOnlineRoomSettingsDto settings =
            new BattleOnlineRoomSettingsDto();

    /*
     * CLASSIC: câu chung của cả phòng.
     * COUNTDOWN: getRoom() sẽ trả câu riêng cho account hiện tại.
     * Broadcast COUNTDOWN không gửi currentQuestion.
     */
    private BattleOnlineQuestionDto currentQuestion;

    private int currentQuestionIndex;
    private int totalQuestions;

    /*
     * CLASSIC.
     */
    private long questionEndsAt;
    private boolean questionTimerPaused;
    private long questionTimerRemainingMillis;
    private boolean videoSynchronized;
    private String videoPhase;
    private double videoPositionSeconds;
    private long videoRevision;
    private long videoQuestionRound;
    public long getVideoQuestionRound() { return videoQuestionRound; }
    public void setVideoQuestionRound(long value) { videoQuestionRound = value; }
    private long demonTimeOffsetMillis;
    public long getDemonTimeOffsetMillis() { return demonTimeOffsetMillis; }
    public void setDemonTimeOffsetMillis(long value) { demonTimeOffsetMillis = value; }
    public boolean isVideoSynchronized() { return videoSynchronized; }
    public void setVideoSynchronized(boolean value) { videoSynchronized = value; }
    public String getVideoPhase() { return videoPhase; }
    public void setVideoPhase(String value) { videoPhase = value; }
    public double getVideoPositionSeconds() { return videoPositionSeconds; }
    public void setVideoPositionSeconds(double value) { videoPositionSeconds = value; }
    public long getVideoRevision() { return videoRevision; }
    public void setVideoRevision(long value) { videoRevision = value; }

    /*
     * COUNTDOWN.
     */
    private long matchEndsAt;
    private boolean giftOpening;
    private boolean findMistakesRace;
    private Integer findMistakesRank;
    private int findMistakesEggMinimum;
    private int findMistakesFinished;
    private int findMistakesPlayers;
    private long giftOpeningEndsAt;

    private long serverTime;
    private long finishedExpiresAt;

    /*
     * ESCAPE_DUMB_DEMON: vị trí âm gần ĐỘI 1, vị trí dương gần ĐỘI 2.
     * Khoảng cách tối đa mỗi phía bằng ceil(20% tổng số câu của bài).
     */
    private int dumbBallPosition;
    private int dumbBallMaxDistance;
    private DemonDefenseGame.Snapshot demonDefense;
    private DemonDefenseGame.BagState demonBag;

    public DemonDefenseGame.BagState getDemonBag() { return demonBag; }
    public void setDemonBag(DemonDefenseGame.BagState value) { demonBag = value; }
    private GiftDropGame.Snapshot giftDrop;
    private GiftLightningGame.Snapshot giftLightning;
    private String lumLuckyAppearance;
    public String getLumLuckyAppearance() { return lumLuckyAppearance; }
    public void setLumLuckyAppearance(String value) { lumLuckyAppearance = value; }
    public GiftLightningGame.Snapshot getGiftLightning() { return giftLightning; }
    public void setGiftLightning(GiftLightningGame.Snapshot value) { giftLightning = value; }
    private Integer giftCredits;
    private Long giftCreditVersion;
    public Long getGiftCreditVersion() { return giftCreditVersion; }
    public void setGiftCreditVersion(Long giftCreditVersion) { this.giftCreditVersion = giftCreditVersion; }
    public GiftDropGame.Snapshot getGiftDrop() { return giftDrop; }
    public void setGiftDrop(GiftDropGame.Snapshot giftDrop) { this.giftDrop = giftDrop; }
    public Integer getGiftCredits() { return giftCredits; }
    public void setGiftCredits(Integer giftCredits) { this.giftCredits = giftCredits; }

    public DemonDefenseGame.Snapshot getDemonDefense() { return demonDefense; }
    public void setDemonDefense(DemonDefenseGame.Snapshot demonDefense) { this.demonDefense = demonDefense; }

    /*
     * Server-side lazy preload của bài đã chọn.
     */
    private boolean loadingQuestions;
    private boolean allQuestionsLoaded;
    private boolean questionsReady;
    private boolean preloadError;
    private String preloadErrorMessage;

    private int loadedQuestionCount;
    private int totalLessonWords;
    private int availableQuestionCount;

    /* GUESS_WORD: kết quả câu vừa kết thúc, chỉ HOST dùng để đối chiếu. */
    private String lastGuessWord;
    private String lastGuessMeaning;
    private long lastGuessSequence;
    private List<BattleOnlineGuessAnswerDto> lastGuessAnswers =
            new ArrayList<BattleOnlineGuessAnswerDto>();

    /* GUESS_WORD: QUESTION | REVIEW | WAITING_HOST. */
    private String guessPhase;
    private boolean guessAnswerRevealed;
    private long guessReviewEndsAt;

    /*
     * COUNTDOWN: chỉ REST snapshot riêng của account mới có pendingSkillType.
     * WebSocket generic luôn để null để không lộ state cá nhân.
     */
    private String pendingSkillType;

    /*
     * COUNTDOWN: tối đa 4 username được backend random làm mục tiêu
     * cho skill đang chờ. Đây cũng là state riêng của account.
     */
    private List<String> pendingSkillTargetUsernames =
            new ArrayList<String>();
    private List<String> rottenEggTargetUsernames = new ArrayList<String>();

    /*
     * XIN_TIEN: toàn bộ trường dưới đây là state riêng của viewer.
     * WebSocket generic không bao giờ chứa mật khẩu hay phương án đoán.
     */
    private boolean passwordSelectionRequired;
    private String currentPassword;

    private List<BattleOnlinePasswordOptionDto> passwordOptions =
            new ArrayList<BattleOnlinePasswordOptionDto>();

    private long passwordGuessEndsAt;
    private String pendingPasswordGuessTargetUsername;
    private String pendingPasswordGuessTargetDisplayName;

    private List<BattleOnlinePasswordOptionDto> passwordGuessOptions =
            new ArrayList<BattleOnlinePasswordOptionDto>();

    /*
     * COUNTDOWN/MONEY_BEG: private state của viewer sau khi trả lời sai.
     * Generic WebSocket luôn để trống để không công khai đáp án đúng.
     */
    private long wrongAnswerPenaltyUntil;
    private String wrongAnswerQuestion;
    private String wrongAnswerCorrectAnswer;
    private String wrongAnswerSelectedAnswer;

    /*
     * Nhật ký skill chung, mới nhất đứng trước.
     */
    private List<BattleOnlineEventDto> recentEvents =
            new ArrayList<BattleOnlineEventDto>();

    public BattleOnlineRoomDto() {
    }

    public long getFinishedExpiresAt() {
        return finishedExpiresAt;
    }

    public void setFinishedExpiresAt(long finishedExpiresAt) {
        this.finishedExpiresAt = finishedExpiresAt;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getHostUsername() {
        return hostUsername;
    }

    public void setHostUsername(String hostUsername) {
        this.hostUsername = hostUsername;
    }

    public List<BattleOnlinePlayerDto> getPlayers() {
        return players;
    }

    public void setPlayers(List<BattleOnlinePlayerDto> players) {
        this.players = players;
    }

    public BattleOnlineRoomSettingsDto getSettings() {
        return settings;
    }

    public void setSettings(BattleOnlineRoomSettingsDto settings) {
        this.settings = settings;
    }

    public BattleOnlineQuestionDto getCurrentQuestion() {
        return currentQuestion;
    }

    public void setCurrentQuestion(BattleOnlineQuestionDto currentQuestion) {
        this.currentQuestion = currentQuestion;
    }

    public int getCurrentQuestionIndex() {
        return currentQuestionIndex;
    }

    public void setCurrentQuestionIndex(int currentQuestionIndex) {
        this.currentQuestionIndex = currentQuestionIndex;
    }

    public int getTotalQuestions() {
        return totalQuestions;
    }

    public void setTotalQuestions(int totalQuestions) {
        this.totalQuestions = totalQuestions;
    }

    public long getQuestionEndsAt() {
        return questionEndsAt;
    }

    public void setQuestionEndsAt(long questionEndsAt) {
        this.questionEndsAt = questionEndsAt;
    }

    public boolean isQuestionTimerPaused() { return questionTimerPaused; }
    public void setQuestionTimerPaused(boolean value) { questionTimerPaused = value; }
    public long getQuestionTimerRemainingMillis() { return questionTimerRemainingMillis; }
    public void setQuestionTimerRemainingMillis(long value) { questionTimerRemainingMillis = value; }

    public long getMatchEndsAt() {
        return matchEndsAt;
    }

    public void setMatchEndsAt(long matchEndsAt) {
        this.matchEndsAt = matchEndsAt;
    }

    public boolean isGiftOpening() { return giftOpening; }
    public boolean isFindMistakesRace() { return findMistakesRace; }
    public void setFindMistakesRace(boolean value) { findMistakesRace = value; }
    public Integer getFindMistakesRank() { return findMistakesRank; }
    public void setFindMistakesRank(Integer value) { findMistakesRank = value; }
    public int getFindMistakesEggMinimum() { return findMistakesEggMinimum; }
    public void setFindMistakesEggMinimum(int value) { findMistakesEggMinimum = value; }
    public int getFindMistakesFinished() { return findMistakesFinished; }
    public void setFindMistakesFinished(int value) { findMistakesFinished = value; }
    public int getFindMistakesPlayers() { return findMistakesPlayers; }
    public void setFindMistakesPlayers(int value) { findMistakesPlayers = value; }
    public void setGiftOpening(boolean value) { giftOpening = value; }
    public long getGiftOpeningEndsAt() { return giftOpeningEndsAt; }
    public void setGiftOpeningEndsAt(long value) { giftOpeningEndsAt = value; }

    public long getServerTime() {
        return serverTime;
    }

    public void setServerTime(long serverTime) {
        this.serverTime = serverTime;
    }

    public int getDumbBallPosition() {
        return dumbBallPosition;
    }

    public void setDumbBallPosition(int dumbBallPosition) {
        this.dumbBallPosition = dumbBallPosition;
    }

    public int getDumbBallMaxDistance() {
        return dumbBallMaxDistance;
    }

    public void setDumbBallMaxDistance(int dumbBallMaxDistance) {
        this.dumbBallMaxDistance = dumbBallMaxDistance;
    }

    public boolean isLoadingQuestions() {
        return loadingQuestions;
    }

    public void setLoadingQuestions(boolean loadingQuestions) {
        this.loadingQuestions = loadingQuestions;
    }

    public boolean isAllQuestionsLoaded() {
        return allQuestionsLoaded;
    }

    public void setAllQuestionsLoaded(boolean allQuestionsLoaded) {
        this.allQuestionsLoaded = allQuestionsLoaded;
    }

    public boolean isQuestionsReady() {
        return questionsReady;
    }

    public void setQuestionsReady(boolean questionsReady) {
        this.questionsReady = questionsReady;
    }

    public boolean isPreloadError() {
        return preloadError;
    }

    public void setPreloadError(boolean preloadError) {
        this.preloadError = preloadError;
    }

    public String getPreloadErrorMessage() { return preloadErrorMessage; }
    public void setPreloadErrorMessage(String value) { preloadErrorMessage = value; }

    public int getLoadedQuestionCount() {
        return loadedQuestionCount;
    }

    public void setLoadedQuestionCount(int loadedQuestionCount) {
        this.loadedQuestionCount = loadedQuestionCount;
    }

    public int getTotalLessonWords() {
        return totalLessonWords;
    }

    public void setTotalLessonWords(int totalLessonWords) {
        this.totalLessonWords = totalLessonWords;
    }

    public int getAvailableQuestionCount() {
        return availableQuestionCount;
    }

    public void setAvailableQuestionCount(int availableQuestionCount) {
        this.availableQuestionCount = availableQuestionCount;
    }

    public String getLastGuessWord() { return lastGuessWord; }
    public void setLastGuessWord(String lastGuessWord) { this.lastGuessWord = lastGuessWord; }
    public String getLastGuessMeaning() { return lastGuessMeaning; }
    public void setLastGuessMeaning(String lastGuessMeaning) { this.lastGuessMeaning = lastGuessMeaning; }
    public long getLastGuessSequence() { return lastGuessSequence; }
    public void setLastGuessSequence(long lastGuessSequence) { this.lastGuessSequence = lastGuessSequence; }
    public List<BattleOnlineGuessAnswerDto> getLastGuessAnswers() { return lastGuessAnswers; }
    public void setLastGuessAnswers(List<BattleOnlineGuessAnswerDto> lastGuessAnswers) { this.lastGuessAnswers = lastGuessAnswers; }
    public String getGuessPhase() { return guessPhase; }
    public void setGuessPhase(String guessPhase) { this.guessPhase = guessPhase; }
    public boolean isGuessAnswerRevealed() { return guessAnswerRevealed; }
    public void setGuessAnswerRevealed(boolean guessAnswerRevealed) { this.guessAnswerRevealed = guessAnswerRevealed; }
    public long getGuessReviewEndsAt() { return guessReviewEndsAt; }
    public void setGuessReviewEndsAt(long guessReviewEndsAt) { this.guessReviewEndsAt = guessReviewEndsAt; }

    public String getPendingSkillType() {
        return pendingSkillType;
    }

    public void setPendingSkillType(String pendingSkillType) {
        this.pendingSkillType = pendingSkillType;
    }

    public List<String> getPendingSkillTargetUsernames() {
        return pendingSkillTargetUsernames;
    }

    public void setPendingSkillTargetUsernames(
            List<String> pendingSkillTargetUsernames) {
        this.pendingSkillTargetUsernames = pendingSkillTargetUsernames;
    }

    public List<String> getRottenEggTargetUsernames() { return rottenEggTargetUsernames; }
    public void setRottenEggTargetUsernames(List<String> value) { rottenEggTargetUsernames = value; }

    public boolean isPasswordSelectionRequired() {
        return passwordSelectionRequired;
    }

    public void setPasswordSelectionRequired(boolean passwordSelectionRequired) {
        this.passwordSelectionRequired = passwordSelectionRequired;
    }

    public String getCurrentPassword() {
        return currentPassword;
    }

    public void setCurrentPassword(String currentPassword) {
        this.currentPassword = currentPassword;
    }

    public List<BattleOnlinePasswordOptionDto> getPasswordOptions() {
        return passwordOptions;
    }

    public void setPasswordOptions(
            List<BattleOnlinePasswordOptionDto> passwordOptions) {
        this.passwordOptions = passwordOptions;
    }

    public long getPasswordGuessEndsAt() { return passwordGuessEndsAt; }

    public void setPasswordGuessEndsAt(long passwordGuessEndsAt) { this.passwordGuessEndsAt = passwordGuessEndsAt; }

    public String getPendingPasswordGuessTargetUsername() {
        return pendingPasswordGuessTargetUsername;
    }

    public void setPendingPasswordGuessTargetUsername(
            String pendingPasswordGuessTargetUsername) {
        this.pendingPasswordGuessTargetUsername =
                pendingPasswordGuessTargetUsername;
    }

    public String getPendingPasswordGuessTargetDisplayName() {
        return pendingPasswordGuessTargetDisplayName;
    }

    public void setPendingPasswordGuessTargetDisplayName(
            String pendingPasswordGuessTargetDisplayName) {
        this.pendingPasswordGuessTargetDisplayName =
                pendingPasswordGuessTargetDisplayName;
    }

    public List<BattleOnlinePasswordOptionDto> getPasswordGuessOptions() {
        return passwordGuessOptions;
    }

    public void setPasswordGuessOptions(
            List<BattleOnlinePasswordOptionDto> passwordGuessOptions) {
        this.passwordGuessOptions = passwordGuessOptions;
    }

    public long getWrongAnswerPenaltyUntil() {
        return wrongAnswerPenaltyUntil;
    }

    public void setWrongAnswerPenaltyUntil(long wrongAnswerPenaltyUntil) {
        this.wrongAnswerPenaltyUntil = wrongAnswerPenaltyUntil;
    }

    public String getWrongAnswerQuestion() {
        return wrongAnswerQuestion;
    }

    public void setWrongAnswerQuestion(String wrongAnswerQuestion) {
        this.wrongAnswerQuestion = wrongAnswerQuestion;
    }

    public String getWrongAnswerCorrectAnswer() {
        return wrongAnswerCorrectAnswer;
    }

    public void setWrongAnswerCorrectAnswer(String wrongAnswerCorrectAnswer) {
        this.wrongAnswerCorrectAnswer = wrongAnswerCorrectAnswer;
    }

    public String getWrongAnswerSelectedAnswer() {
        return wrongAnswerSelectedAnswer;
    }

    public void setWrongAnswerSelectedAnswer(String wrongAnswerSelectedAnswer) {
        this.wrongAnswerSelectedAnswer = wrongAnswerSelectedAnswer;
    }

    public List<BattleOnlineEventDto> getRecentEvents() {
        return recentEvents;
    }

    public void setRecentEvents(List<BattleOnlineEventDto> recentEvents) {
        this.recentEvents = recentEvents;
    }
}
