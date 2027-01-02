package com.globits.richy.question;

import com.globits.richy.domain.*;
import com.globits.richy.dto.AssignmentTopicDto;
import com.globits.richy.dto.QuestionDto;
import com.globits.richy.dto.TopicCategoryDto;
import com.globits.richy.dto.TopicDto;
import com.globits.richy.dto.VocabularyBulkActionDto;
import com.globits.richy.dto.VocabularyExportRowDto;
import com.globits.richy.dto.VocabularyLessonBulkActionDto;
import com.globits.richy.repository.QuestionRepository;
import com.globits.richy.repository.TopicCategoryRepository;
import com.globits.richy.repository.TopicRepository;
import com.globits.richy.service.impl.QuestionServiceImpl;
import com.globits.richy.service.impl.TopicCategoryVisibilityService;
import com.globits.richy.service.impl.TopicServiceImpl;
import com.globits.security.domain.User;
import com.globits.security.repository.UserRepository;
import java.util.*;
import javax.persistence.Entity;
import javax.persistence.EntityManager;
import javax.persistence.LockModeType;
import org.h2.jdbcx.JdbcDataSource;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;
import org.junit.*;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

/** Exercise the real lesson links and JPQL filters against Hibernate, including unlink-only deletion. */
public class VocabularyWorkspacePersistenceTest {
    private static SessionFactory factory;
    private EntityManager manager;
    private QuestionServiceImpl cards;
    private TopicServiceImpl lessons;
    private Long lessonId, foreignLessonId;

    @BeforeClass public static void database() throws Exception {
        JdbcDataSource source = new JdbcDataSource(); source.setURL("jdbc:h2:mem:vocabulary_workspace;MODE=MSSQLServer;DB_CLOSE_DELAY=-1");
        Configuration config = new Configuration().setProperty("hibernate.dialect", "org.hibernate.dialect.H2Dialect")
            .setProperty("hibernate.hbm2ddl.auto", "create-drop").setProperty("hibernate.show_sql", "false")
            .setProperty("hibernate.generate_statistics", "true");
        config.getProperties().put("hibernate.connection.datasource", source);
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));
        for (String base : Arrays.asList("com.globits.richy", "com.globits.core", "com.globits.security")) {
            for (org.springframework.beans.factory.config.BeanDefinition entity : scanner.findCandidateComponents(base)) {
                config.addAnnotatedClass(Class.forName(entity.getBeanClassName()));
            }
        }
        factory = config.buildSessionFactory();
        EntityManager seed = factory.createEntityManager(); seed.getTransaction().begin();
        for (int index = 1; index <= 6; index++) { QuestionType type = new QuestionType(); type.setName("Type " + index); seed.persist(type); }
        seed.getTransaction().commit(); seed.close();
    }
    @AfterClass public static void closeDatabase() { if (factory != null) factory.close(); }
    @Before public void setup() {
        manager = factory.createEntityManager(); manager.getTransaction().begin();
        User owner = user(), other = user();
        Topic lesson = topic(owner), foreign = topic(other); lessonId = lesson.getId(); foreignLessonId = foreign.getId();
        Question alpha = word(owner, "alpha", "nghĩa một", 1, lesson);
        word(owner, "listening", "nghe", 5, lesson); word(owner, "orphan", "chưa vào bài", 1, null);
        word(other, "foreign", "từ người khác", 1, foreign);
        Question nested = word(owner, "nested", "mục con", 1, null); nested.setParent(alpha);
        manager.flush(); manager.clear();
        cards = new QuestionServiceImpl(); ReflectionTestUtils.setField(cards, "manager", manager);
        lessons = new TopicServiceImpl(); ReflectionTestUtils.setField(lessons, "manager", manager);
        TopicRepository repository = new JpaRepositoryFactory(manager).getRepository(TopicRepository.class);
        ReflectionTestUtils.setField(cards, "topicRepository", repository);
        ReflectionTestUtils.setField(lessons, "topicRepository", repository);
        QuestionRepository questions = mock(QuestionRepository.class);
        doAnswer(call -> { manager.flush(); return null; }).when(questions).flush();
        ReflectionTestUtils.setField(cards, "questionRepository", questions);
        UserRepository users = mock(UserRepository.class);
        when(users.findForVocabularyUpdate(anyLong())).thenAnswer(call -> manager.find(User.class, call.getArguments()[0], LockModeType.PESSIMISTIC_WRITE));
        ReflectionTestUtils.setField(cards, "userRepository", users);
        ReflectionTestUtils.setField(lessons, "userRepository", users);
        TopicCategoryRepository categories = mock(TopicCategoryRepository.class);
        when(categories.findOne(anyLong())).thenAnswer(call -> manager.find(TopicCategory.class, call.getArguments()[0]));
        ReflectionTestUtils.setField(lessons, "topicCategoryRepository", categories);
        TopicCategoryVisibilityService visibility = mock(TopicCategoryVisibilityService.class);
        when(visibility.getAllowedCategoryIdsForCurrentStudent()).thenReturn(null);
        ReflectionTestUtils.setField(lessons, "topicCategoryVisibilityService", visibility);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(owner, "",
            Collections.singletonList(new SimpleGrantedAuthority("ROLE_USER"))));
    }
    @After public void cleanup() {
        if (manager != null) { if (manager.getTransaction().isActive()) manager.getTransaction().rollback(); manager.close(); }
        SecurityContextHolder.clearContext();
    }
    private User user() {
        User user = new User(); user.setUsername(UUID.randomUUID().toString()); user.setEmail(user.getUsername() + "@test.local");
        user.setPassword("unused"); manager.persist(user); return user;
    }
    private Topic topic(User owner) { Topic topic = new Topic(); topic.setUser(owner); topic.setName("Vocabulary"); manager.persist(topic); return topic; }
    private Question word(User owner, String text, String meaning, int status, Topic lesson) {
        Question card = new Question(); card.setQuestionType(manager.find(QuestionType.class, 6L)); card.setUser(owner);
        card.setQuestion(text); card.setMotherTongue(meaning); card.setStatus(status); manager.persist(card);
        if (lesson != null) { QuestionTopic link = new QuestionTopic(); link.setQuestion(card); link.setTopic(lesson); manager.persist(link); }
        return card;
    }
    @Test public void exportReads327CardsWithoutLoadingEntitiesOrCollections() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        Topic lesson = topic(owner);
        for (int i = 0; i < 327; i++) {
            Question card = word(owner, "word " + i, "nghĩa " + i, 1, lesson);
            card.setPronounce("/wɜːd/"); card.setLevel("B1");
            card.setPronounceUk("/wɜːd/"); card.setPronounceUs("/wɝːd/");
        }
        word(manager.find(Topic.class, foreignLessonId).getUser(), "private", "riêng", 1, lesson);
        manager.flush(); manager.clear();

        QuestionDto filter = new QuestionDto(); filter.setTopicId(lesson.getId());
        org.hibernate.stat.Statistics stats = factory.getStatistics();
        stats.clear();
        org.springframework.data.domain.Page<VocabularyExportRowDto> page = cards.getVocabularyExportPage(filter, 1, 500);
        assertEquals("/wɜːd/", page.getContent().get(0).pronounceUk);
        assertEquals("/wɝːd/", page.getContent().get(0).pronounceUs);
        assertEquals(327, page.getTotalElements());
        assertEquals(327, page.getContent().size());
        assertEquals(327, page.getContent().stream().map(row -> row.id).distinct().count());
        assertEquals(2, stats.getPrepareStatementCount());
        assertEquals(0, stats.getEntityLoadCount());
        assertEquals(0, stats.getCollectionLoadCount());

        filter.setTextSearch("WORD 326"); filter.setFindExactWord(true);
        List<VocabularyExportRowDto> matches = cards.getVocabularyExportPage(filter, 1, 500).getContent();
        assertEquals(1, matches.size());
        VocabularyExportRowDto row = matches.get(0);
        assertEquals("word 326", row.question); assertEquals("nghĩa 326", row.motherTongue);
        assertEquals("/wɜːd/", row.pronounce); assertEquals("B1", row.level);
    }
    @Test public void treeCatalogReadsOnlyMetadataAndKeepsSharedAndPrivateVisibility() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        User other = manager.find(Topic.class, foreignLessonId).getUser();
        TopicCategory root = new TopicCategory(); root.setName("Root"); manager.persist(root);
        TopicCategory shared = new TopicCategory(); shared.setName("Shared branch"); shared.setParent(root); manager.persist(shared);
        TopicCategory personal = new TopicCategory(); personal.setName("My folder"); personal.setOwnerId(owner.getId()); manager.persist(personal);
        TopicCategory foreign = new TopicCategory(); foreign.setName("Someone else"); foreign.setOwnerId(other.getId()); manager.persist(foreign);
        TopicCategory hiddenForClass = new TopicCategory(); hiddenForClass.setName("Hidden for class"); manager.persist(hiddenForClass);
        for (int index = 0; index < 150; index++) {
            Topic lesson = topic(owner); lesson.setName("Lesson " + index); lesson.setTopicCategory(shared);
            lesson.setContentHtml(String.join("", Collections.nCopies(100, "<p>Full lesson content</p>")));
        }
        Topic mine = topic(owner); mine.setTopicCategory(personal); mine.setName("My private lesson");
        Topic hidden = topic(owner); hidden.setIsShow(false); hidden.setTopicCategory(shared);
        Topic inaccessible = topic(owner); inaccessible.setTopicCategory(foreign);
        Topic restricted = topic(owner); restricted.setTopicCategory(hiddenForClass);
        manager.flush(); manager.clear();

        TopicCategoryVisibilityService visibility = (TopicCategoryVisibilityService)
                ReflectionTestUtils.getField(lessons, "topicCategoryVisibilityService");
        when(visibility.getAllowedCategoryIdsForCurrentStudent()).thenReturn(Collections.singleton(shared.getId()));
        TopicDto request = new TopicDto(); request.setUserId(owner.getId());
        org.hibernate.stat.Statistics statistics = factory.getStatistics();
        statistics.clear();
        List<com.globits.richy.dto.TopicForListAllDto> catalog = lessons.getAllTopics(request);
        assertEquals(151, catalog.size());
        for (com.globits.richy.dto.TopicForListAllDto entry : catalog) {
            assertEquals(owner.getId(), entry.getUserId());
            assertEquals(owner.getUsername(), entry.getUsername());
            assertTrue(entry.getCategoryId().equals(shared.getId()) || entry.getCategoryId().equals(personal.getId()));
        }
        assertEquals("The complete topic catalog should use one metadata query", 1L, statistics.getPrepareStatementCount());
        assertEquals("No Topic, content, category or User entity should be loaded", 0L, statistics.getEntityLoadCount());

        com.globits.richy.service.impl.TopicCategoryServiceImpl groups = new com.globits.richy.service.impl.TopicCategoryServiceImpl();
        ReflectionTestUtils.setField(groups, "manager", manager);
        ReflectionTestUtils.setField(groups, "topicCategoryVisibilityService", visibility);
        statistics.clear();
        org.springframework.data.domain.Page<TopicCategoryDto> folders = groups.getPageObject(new TopicCategoryDto(), 1, 500);
        assertEquals(2, folders.getTotalElements());
        for (TopicCategoryDto folder : folders.getContent()) {
            assertFalse(folder.isParentSpecified());
            if (folder.getId().equals(shared.getId())) {
                assertEquals(root.getId(), folder.getParentId());
                assertFalse(folder.isPersonal());
            } else {
                assertEquals(personal.getId(), folder.getId());
                assertTrue(folder.isPersonal());
            }
        }
        assertEquals("Folder metadata and count each use one query", 2L, statistics.getPrepareStatementCount());
        assertEquals(0L, statistics.getEntityLoadCount());
    }

    @Test public void lessonAllListeningMeaningAndUnassignedQueriesReturnTheCorrectPersonalCards() {
        QuestionDto search = new QuestionDto(); search.setStatus(0);
        assertEquals(3, cards.getVocabularyPage(search, 1, 8).getTotalElements());
        search.setTopicId(lessonId); assertEquals(2, cards.getVocabularyPage(search, 1, 8).getTotalElements());
        search.setStatus(5); assertEquals("listening", cards.getVocabularyPage(search, 1, 8).getContent().get(0).getQuestion());
        search.setStatus(0); search.setTextSearch("NGHĨA MỘT"); search.setFindExactWord(false);
        assertEquals("alpha", cards.getVocabularyPage(search, 1, 8).getContent().get(0).getQuestion());
        search.setTextSearch(null); search.setTopicId(foreignLessonId);
        assertTrue(cards.getVocabularyPage(search, 1, 8).getContent().isEmpty());
        search.setTopicId(null); search.setWithoutTopics(true);
        assertEquals("orphan", cards.getVocabularyPage(search, 1, 8).getContent().get(0).getQuestion());
    }
    @Test public void exactWordSearchKeepsSameWordVariantsAndExcludesPartialMeaningAndOtherOwners() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        Topic lesson = manager.find(Topic.class, lessonId);
        word(owner, "Alpha", "another sense", 1, lesson);
        word(owner, "alphabet", "letters", 1, lesson);
        word(owner, "meaning match", "alpha", 1, lesson);
        word(user(), "alpha", "another owner's card", 1, null);
        manager.flush(); manager.clear();
        QuestionDto search = new QuestionDto(); search.setStatus(0); search.setTextSearch("  ALPHA  ");
        assertTrue(search.isFindExactWord());
        org.springframework.data.domain.Page<QuestionDto> exact = cards.getVocabularyPage(search, 1, 8);
        assertEquals(2, exact.getTotalElements());
        for (QuestionDto card : exact.getContent()) { assertEquals("alpha", card.getQuestion().toLowerCase(Locale.ROOT)); }
        search.setFindExactWord(false);
        assertEquals(4, cards.getVocabularyPage(search, 1, 8).getTotalElements());
        search.setTopicId(foreignLessonId);
        assertEquals(0, cards.getVocabularyPage(search, 1, 8).getTotalElements());
    }
    @Test public void vocabularyDetailsIncludeEveryLinkedTopicRegardlessOfCardPageSize() {
        Question alpha = manager.createQuery("select q from Question q where q.id in (select l.question.id from QuestionTopic l where l.topic.id = :lesson) and q.question = 'alpha'", Question.class)
            .setParameter("lesson", lessonId).getSingleResult();
        for (int index = 1; index <= 35; index++) {
            Topic lesson = topic(alpha.getUser()); lesson.setName("Lesson " + index);
            QuestionTopic link = new QuestionTopic(); link.setQuestion(alpha); link.setTopic(lesson); manager.persist(link);
        }
        manager.flush(); manager.clear();
        QuestionDto search = new QuestionDto(); search.setStatus(0); search.setTextSearch("alpha");
        QuestionDto detail = cards.getVocabularyPage(search, 1, 1).getContent().get(0);
        assertEquals(36, detail.getQuestionTopics().size());
        Set<Long> topicIds = new HashSet<Long>();
        for (com.globits.richy.dto.QuestionTopicDto link : detail.getQuestionTopics()) {
            assertNotNull(link.getTopic().getName()); topicIds.add(link.getTopic().getId());
        }
        assertEquals(36, topicIds.size());
    }
    @Test public void viewerCanDeleteOwnLessonAndKeepItsVocabularyButCannotDeleteAnotherLesson() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(owner, "",
                Collections.singletonList(new SimpleGrantedAuthority("ROLE_VIEWER"))));
        Long before = manager.createQuery("select count(q.id) from Question q", Long.class).getSingleResult();
        try { lessons.deleteObject(foreignLessonId); fail("Viewer cannot delete someone else's lesson"); }
        catch (AccessDeniedException expected) { }
        assertTrue(lessons.deleteObject(lessonId)); manager.flush(); manager.clear();
        assertNull(manager.find(Topic.class, lessonId));
        assertFalse(lessons.deleteObject(lessonId));
        assertEquals(before, manager.createQuery("select count(q.id) from Question q", Long.class).getSingleResult());
        QuestionDto search = new QuestionDto(); search.setStatus(0); search.setWithoutTopics(true);
        assertEquals(3, cards.getVocabularyPage(search, 1, 8).getTotalElements());
        assertNotNull(manager.find(Topic.class, foreignLessonId));
    }

    @Test public void bulkCardMoveReplacesOnlyTheSourceAndKeepsExistingDestinationLinks() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        Topic target = topic(owner), other = topic(owner);
        QuestionDto search = new QuestionDto(); search.setStatus(0); search.setTopicId(lessonId);
        List<Long> selected = cards.getVocabularySelection(search);
        assertEquals(2, selected.size());
        assertEquals(1, cards.getVocabularyPage(search, 1, 1).getNumberOfElements());
        search.setStatus(5);
        assertEquals(1, cards.getVocabularySelection(search).size());
        search.setStatus(0); search.setTextSearch("alpha");
        Long alphaId = cards.getVocabularySelection(search).get(0);
        Question alpha = manager.find(Question.class, alphaId);
        alpha.setCorrectAnswer(8);
        for (Topic lesson : Arrays.asList(target, other)) {
            QuestionTopic link = new QuestionTopic(); link.setQuestion(alpha); link.setTopic(lesson); manager.persist(link);
        }
        manager.flush(); manager.clear();
        VocabularyBulkActionDto move = new VocabularyBulkActionDto();
        move.cardIds = selected; move.sourceTopicId = lessonId; move.targetTopicId = foreignLessonId;
        try { cards.moveVocabularyCards(move); fail("Cannot move cards into another owner's lesson"); }
        catch (AccessDeniedException expected) { }
        move.targetTopicId = target.getId();
        assertEquals(2, cards.moveVocabularyCards(move));
        manager.clear();
        search.setTextSearch(null);
        assertTrue(cards.getVocabularySelection(search).isEmpty());
        search.setTopicId(target.getId());
        assertEquals(new HashSet<Long>(selected), new HashSet<Long>(cards.getVocabularySelection(search)));
        alpha = manager.find(Question.class, alphaId);
        assertEquals(8, alpha.getCorrectAnswer());
        assertEquals(2, alpha.getQuestionTopics().size());
        assertTrue(alpha.getQuestionTopics().stream().anyMatch(link -> other.getId().equals(link.getTopic().getId())));
        try { cards.moveVocabularyCards(move); fail("The previous source is no longer valid"); }
        catch (IllegalStateException expected) { }
    }

    @Test public void bulkCardDeleteRejectsCardsOutsideTheConfirmedSource() {
        QuestionDto search = new QuestionDto(); search.setStatus(0); search.setWithoutTopics(true);
        Long orphan = cards.getVocabularySelection(search).get(0);
        VocabularyBulkActionDto request = new VocabularyBulkActionDto();
        request.cardIds = Collections.singletonList(orphan); request.sourceTopicId = lessonId;
        try { cards.deleteVocabularyCards(request); fail("The selected card is not in the source lesson"); }
        catch (IllegalStateException expected) { }
        assertNotNull(manager.find(Question.class, orphan));
        request.sourceTopicId = null;
        assertEquals(1, cards.deleteVocabularyCards(request));
        assertNull(manager.find(Question.class, orphan));
        search.setWithoutTopics(false); search.setTopicId(lessonId);
        assertEquals(2, cards.getVocabularySelection(search).size());
    }

    @Test public void uncategorizedLessonBulkMoveKeepsCardsAndBulkDeleteOnlyUnlinksThem() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        Topic remaining = topic(owner); remaining.setName("Keep until deleted");
        Question kept = word(owner, "keep this card", "giữ thẻ", 1, remaining);
        TopicCategory shared = new TopicCategory(); shared.setName("Shared"); manager.persist(shared);
        manager.find(Topic.class, lessonId).setTopicCategory(shared);
        TopicCategory parent = new TopicCategory(); parent.setName("Parent"); parent.setOwnerId(owner.getId()); manager.persist(parent);
        TopicCategory child = new TopicCategory(); child.setName("Child"); child.setParent(parent); child.setOwnerId(owner.getId()); manager.persist(child);
        manager.flush(); manager.clear();
        assertEquals(Collections.singletonList(lessonId), lessons.getLessonSelection(null, "Vocabu"));
        TopicDto ungrouped = new TopicDto(); ungrouped.setWithoutCategory(true);
        assertEquals(2, lessons.getPageObject(ungrouped, 1, 10).getTotalElements());
        TopicDto rename = lessons.getObjectById(lessonId); rename.setTopicCategory(null); rename.setName("Vocabulary renamed");
        assertEquals(shared.getId(), lessons.saveObject(rename).getTopicCategory().getId());
        VocabularyLessonBulkActionDto request = new VocabularyLessonBulkActionDto();
        request.lessonIds = Collections.singletonList(lessonId); request.targetCategoryId = child.getId();
        assertEquals(1, lessons.moveLessons(null, request));
        manager.clear();
        assertEquals(child.getId(), manager.find(Topic.class, lessonId).getTopicCategory().getId());
        QuestionDto search = new QuestionDto(); search.setStatus(0); search.setTopicId(lessonId);
        assertEquals(2, cards.getVocabularyPage(search, 1, 8).getTotalElements());
        try { lessons.deleteUncategorizedLessons(request); fail("Cannot remove a categorized lesson from the uncategorized list"); }
        catch (IllegalStateException expected) { }
        request.lessonIds = Collections.singletonList(remaining.getId()); request.targetCategoryId = null;
        assertEquals(1, lessons.deleteUncategorizedLessons(request));
        manager.clear();
        assertNull(manager.find(Topic.class, remaining.getId()));
        assertTrue(manager.find(Question.class, kept.getId()).getQuestionTopics().isEmpty());
        assertNotNull(manager.find(Topic.class, foreignLessonId));
    }

    @Test public void groupedLessonSelectionAndMoveUseTheDirectSourceAndAllowedDestination() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        TopicCategory source = new TopicCategory(); source.setName("IELTS Reading"); source.setOwnerId(owner.getId()); manager.persist(source);
        TopicCategory child = new TopicCategory(); child.setName("Volume"); child.setParent(source); child.setOwnerId(owner.getId()); manager.persist(child);
        TopicCategory shared = new TopicCategory(); shared.setName("Shared"); manager.persist(shared);
        Topic match = manager.find(Topic.class, lessonId); match.setName("VOL 1"); match.setTopicCategory(source);
        Topic foreign = manager.find(Topic.class, foreignLessonId); foreign.setName("VOL 2");
        Topic nonmatch = topic(owner); nonmatch.setName("Grammar"); nonmatch.setTopicCategory(source);
        Topic alreadyInChild = topic(owner); alreadyInChild.setName("VOL 3"); alreadyInChild.setTopicCategory(child);
        manager.flush(); manager.clear();

        List<Long> ids = lessons.getLessonSelection(source.getId(), "VOL");
        assertEquals(Collections.singletonList(lessonId), ids);
        VocabularyLessonBulkActionDto request = new VocabularyLessonBulkActionDto();
        request.lessonIds = ids; request.targetCategoryId = source.getId();
        try { lessons.moveLessons(source.getId(), request); fail("The destination must differ from the source"); }
        catch (IllegalArgumentException expected) { }

        request.targetCategoryId = shared.getId();
        try { lessons.moveLessons(source.getId(), request); fail("A personal lesson cannot move into the shared hierarchy"); }
        catch (AccessDeniedException expected) { }

        request.targetCategoryId = child.getId();
        request.lessonIds = Collections.singletonList(foreignLessonId);
        try { lessons.moveLessons(source.getId(), request); fail("The lesson belongs to another user"); }
        catch (IllegalStateException expected) { }
        request.lessonIds = ids;
        assertEquals(1, lessons.moveLessons(source.getId(), request));
        manager.clear();
        assertTrue(lessons.getLessonSelection(source.getId(), "VOL").isEmpty());
        assertEquals(2, lessons.getLessonSelection(child.getId(), "VOL").size());
        assertNull(manager.find(Topic.class, foreignLessonId).getTopicCategory());
        assertEquals(source.getId(), manager.find(Topic.class, nonmatch.getId()).getTopicCategory().getId());
        QuestionDto search = new QuestionDto(); search.setStatus(0); search.setTopicId(lessonId);
        assertEquals(2, cards.getVocabularyPage(search, 1, 8).getTotalElements());
    }

    @Test public void lessonSortingAndWordCountsApplyBeforePagination() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        Topic populated = manager.find(Topic.class, lessonId);
        populated.setName("Zulu");
        populated.setCreateDate(new org.joda.time.LocalDateTime(2026, 1, 1, 9, 0));
        Topic small = topic(owner); small.setName("Bravo");
        small.setCreateDate(new org.joda.time.LocalDateTime(2026, 2, 1, 9, 0));
        Question word = word(owner, "one", "một", 1, small);
        QuestionTopic duplicate = new QuestionTopic();
        duplicate.setTopic(small); duplicate.setQuestion(word); manager.persist(duplicate);
        Topic empty = topic(owner); empty.setName("Alpha");
        empty.setCreateDate(new org.joda.time.LocalDateTime(2026, 4, 1, 9, 0));
        manager.flush();
        // Use stored timestamps, since the entity audit listener stamps every fixture update.
        manager.createQuery("update Topic t set t.modifyDate = null where t.user.id = :owner")
                .setParameter("owner", owner.getId()).executeUpdate();
        manager.createQuery("update Topic t set t.modifyDate = :modified where t.id = :id")
                .setParameter("modified", new org.joda.time.LocalDateTime(2026, 3, 1, 9, 0))
                .setParameter("id", populated.getId()).executeUpdate();
        manager.clear();

        TopicDto search = new TopicDto();
        search.setLessonSortField("words"); search.setLessonSortDirection("asc");
        org.springframework.data.domain.Page<TopicDto> firstPage = lessons.getPageObject(search, 1, 1);
        assertEquals(3L, firstPage.getTotalElements());
        assertEquals(empty.getId(), firstPage.getContent().get(0).getId());
        assertEquals(Long.valueOf(0), firstPage.getContent().get(0).getWordCount());
        TopicDto second = lessons.getPageObject(search, 2, 1).getContent().get(0);
        assertEquals(small.getId(), second.getId());
        assertEquals(Long.valueOf(1), second.getWordCount());
        search.setLessonSortDirection("desc");
        TopicDto biggest = lessons.getPageObject(search, 1, 1).getContent().get(0);
        assertEquals(populated.getId(), biggest.getId());
        assertEquals(Long.valueOf(2), biggest.getWordCount());

        search.setLessonSortField("name"); search.setLessonSortDirection("asc");
        assertEquals(empty.getId(), lessons.getPageObject(search, 1, 1).getContent().get(0).getId());
        search.setLessonSortDirection("desc");
        assertEquals(populated.getId(), lessons.getPageObject(search, 1, 1).getContent().get(0).getId());
        search.setLessonSortField("created");
        assertEquals(small.getId(), lessons.getPageObject(search, 2, 1).getContent().get(0).getId());
        search.setLessonSortField("modified");
        assertEquals(populated.getId(), lessons.getPageObject(search, 2, 1).getContent().get(0).getId());
    }

    @Test public void onlyAdminCanHideAndRestoreALessonInTheDailyVocabPicker() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        User viewer = manager.find(Topic.class, foreignLessonId).getUser();
        TopicCategory folder = new TopicCategory(); folder.setName("Shared vocabulary"); manager.persist(folder);
        manager.find(Topic.class, lessonId).setTopicCategory(folder);
        manager.flush();
        TopicDto search = new TopicDto(); search.setUserId(owner.getId()); search.setTopicCategory(new TopicCategoryDto(folder));
        UsernamePasswordAuthenticationToken learnerLogin = new UsernamePasswordAuthenticationToken(viewer, "",
                Collections.singletonList(new SimpleGrantedAuthority("ROLE_VIEWER")));
        UsernamePasswordAuthenticationToken adminLogin = new UsernamePasswordAuthenticationToken(owner, "",
                Collections.singletonList(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(learnerLogin);
        assertEquals(1, lessons.getPageObjectForGames(search, 1, 20).getTotalElements());
        try { lessons.setLessonVisibility(lessonId, false); fail("A learner may not change sharing"); }
        catch (AccessDeniedException expected) { }

        SecurityContextHolder.getContext().setAuthentication(adminLogin);
        assertTrue(lessons.setLessonVisibility(lessonId, false));
        manager.clear();
        search.setLessonSortField("created");
        TopicDto hidden = lessons.getPageObject(search, 1, 20).getContent().get(0);
        assertEquals(Boolean.FALSE, hidden.getIsShow());
        assertEquals(Long.valueOf(2), hidden.getWordCount());
        SecurityContextHolder.getContext().setAuthentication(learnerLogin);
        assertEquals(0, lessons.getPageObjectForGames(search, 1, 20).getTotalElements());

        SecurityContextHolder.getContext().setAuthentication(adminLogin);
        assertTrue(lessons.setLessonVisibility(lessonId, true));
        SecurityContextHolder.getContext().setAuthentication(learnerLogin);
        assertEquals(1, lessons.getPageObjectForGames(search, 1, 20).getTotalElements());
    }

    @Test public void privateLessonCategoriesAreOwnerScopedAndHiddenFromSharedReaders() {
        User owner = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        User other = manager.find(Topic.class, foreignLessonId).getUser();
        TopicCategory privateFolder = new TopicCategory();
        privateFolder.setName("Private folder");
        privateFolder.setOwnerId(owner.getId());
        manager.persist(privateFolder);
        TopicDto move = lessons.getObjectById(lessonId);
        move.setTopicCategory(new TopicCategoryDto(privateFolder));
        assertEquals(privateFolder.getId(), lessons.saveObject(move).getTopicCategory().getId());
        assertEquals(1, lessons.getPageObjectForGames(new TopicDto(), 1, 10).getTotalElements());
        assertNull(new AssignmentTopicDto(manager.find(Topic.class, lessonId)).getCategoryId());

        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(other, "",
                Collections.singletonList(new SimpleGrantedAuthority("ROLE_VIEWER"))));
        TopicDto otherSource = new TopicDto(); otherSource.setUserId(owner.getId());
        assertEquals(foreignLessonId, lessons.getPageObject(otherSource, 1, 10).getContent().get(0).getId());
        assertEquals(0, lessons.getPageObjectForGames(otherSource, 1, 10).getTotalElements());
        assertTrue(lessons.getAllTopics(otherSource).isEmpty());
        assertNull(lessons.getObjectById(lessonId));
        assertNull(new TopicDto(manager.find(Topic.class, lessonId)).getTopicCategory());
        move = lessons.getObjectById(foreignLessonId);
        move.setTopicCategory(new TopicCategoryDto(privateFolder));
        try { lessons.saveObject(move); fail("Viewer cannot attach a lesson to another user's folder"); }
        catch (AccessDeniedException expected) { }
    }
}
