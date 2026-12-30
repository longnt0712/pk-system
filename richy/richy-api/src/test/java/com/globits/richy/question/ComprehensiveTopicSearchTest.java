package com.globits.richy.question;

import com.globits.richy.domain.*;
import com.globits.richy.dto.*;
import com.globits.richy.service.impl.QuestionServiceImpl;
import com.globits.richy.service.impl.EnrolmentClassServiceImpl;
import com.globits.richy.repository.QuestionRepository;
import com.globits.richy.repository.QuestionTopicRepository;
import com.globits.richy.repository.TopicCategoryRepository;
import com.globits.richy.service.impl.TopicCategoryServiceImpl;
import com.globits.richy.service.impl.TopicCategoryVisibilityService;
import com.globits.richy.service.impl.TopicServiceImpl;
import com.globits.security.domain.User;
import com.globits.security.repository.UserRepository;
import java.util.*;
import java.util.stream.Collectors;
import javax.persistence.Entity;
import javax.persistence.EntityManager;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.*;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

/** Exercises the real catalog search and count queries using an isolated database. */
public class ComprehensiveTopicSearchTest {
    private static SessionFactory factory;
    private EntityManager manager;
    private QuestionServiceImpl service;
    private QuestionType type;
    private User owner;
    private Topic topic;
    private TopicCategory category;

    @BeforeClass public static void createDatabase() throws Exception {
        JdbcDataSource dataSource = new JdbcDataSource();
        dataSource.setURL("jdbc:h2:mem:comprehensive_topic_search;MODE=MSSQLServer;DB_CLOSE_DELAY=-1");
        Configuration config = new Configuration().setProperty("hibernate.dialect", "org.hibernate.dialect.H2Dialect")
                .setProperty("hibernate.hbm2ddl.auto", "create-drop").setProperty("hibernate.show_sql", "false");
        config.getProperties().put("hibernate.connection.datasource", dataSource);
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));
        for (String basePackage : Arrays.asList("com.globits.richy", "com.globits.core", "com.globits.security")) {
            for (org.springframework.beans.factory.config.BeanDefinition definition : scanner.findCandidateComponents(basePackage)) {
                config.addAnnotatedClass(Class.forName(definition.getBeanClassName()));
            }
        }
        factory = config.buildSessionFactory();
    }
    @AfterClass public static void closeDatabase() { if (factory != null) factory.close(); }
    @Before public void seed() {
        manager = factory.createEntityManager(); manager.getTransaction().begin();
        service = new QuestionServiceImpl(); ReflectionTestUtils.setField(service, "manager", manager);
        type = new QuestionType(); type.setName("Tests"); manager.persist(type);
        com.globits.richy.repository.QuestionTypeRepository types = mock(com.globits.richy.repository.QuestionTypeRepository.class);
        when(types.getOne(type.getId())).thenReturn(type); ReflectionTestUtils.setField(service, "questionTypeRepository", types);
        owner = new User(); owner.setUsername("topic-owner"); owner.setEmail("owner@example.test"); owner.setPassword("unused"); manager.persist(owner);
        category = new TopicCategory(); category.setName("GRADE 6"); manager.persist(category);
        topic = topic("Animals"); Topic another = topic("Food");
        question("Standalone", 7, "COMPREHENSIVE"); question("Draft", 6, "COMPREHENSIVE");
        question("Hidden", 8, "COMPREHENSIVE"); question("Reading", 7, null);
        Question tagged = question("Tagged", 7, "COMPREHENSIVE"); link(tagged, topic); link(tagged, another);
        manager.flush(); manager.clear();
    }
    @After public void rollback() {
        org.springframework.security.core.context.SecurityContextHolder.clearContext();
        if (manager != null) { if (manager.getTransaction().isActive()) manager.getTransaction().rollback(); manager.close(); }
    }
    private Topic topic(String name) { Topic value = new Topic(); value.setName(name); value.setTopicCategory(category); value.setUser(owner); manager.persist(value); return value; }

    private void login(User user, String role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user, "",
                Collections.singletonList(new SimpleGrantedAuthority(role))));
    }

    private TopicCategoryServiceImpl categoryService() {
        TopicCategoryServiceImpl groups = new TopicCategoryServiceImpl();
        ReflectionTestUtils.setField(groups, "manager", manager);
        ReflectionTestUtils.setField(groups, "topicCategoryRepository",
                new JpaRepositoryFactory(manager).getRepository(TopicCategoryRepository.class));
        TopicCategoryVisibilityService visibility = mock(TopicCategoryVisibilityService.class);
        when(visibility.getAllowedCategoryIdsForCurrentStudent()).thenReturn(null);
        ReflectionTestUtils.setField(groups, "topicCategoryVisibilityService", visibility);
        UserRepository users = mock(UserRepository.class);
        when(users.findForVocabularyUpdate(anyLong())).thenAnswer(call -> manager.find(
                User.class, call.getArguments()[0], javax.persistence.LockModeType.PESSIMISTIC_WRITE));
        ReflectionTestUtils.setField(groups, "userRepository", users);
        return groups;
    }

    @Test public void categoryHierarchyPersistsMovesAndRejectsCyclesWithoutFlatteningLegacyEdits() throws Exception {
        login(owner, "ROLE_ADMIN");
        TopicCategoryServiceImpl groups = categoryService();
        com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();

        TopicCategoryDto child = json.readValue("{\"name\":\"Reading\",\"parentId\":" + category.getId() + "}", TopicCategoryDto.class);
        assertTrue(groups.saveObject(child));
        manager.flush(); manager.clear();
        TopicCategoryDto savedChild = groups.getPageObject(new TopicCategoryDto(), 1, 20).getContent().stream()
                .filter(row -> "Reading".equals(row.getName())).findFirst().get();
        assertEquals(category.getId(), savedChild.getParentId());

        TopicCategoryDto cycle = new TopicCategoryDto(category);
        cycle.setParentId(savedChild.getId());
        try { groups.saveObject(cycle); fail("A child cannot become its own ancestor"); }
        catch (IllegalArgumentException expected) { assertTrue(expected.getMessage().contains("nhóm con")); }
        try { groups.deleteObject(category.getId()); fail("A parent with children cannot be deleted"); }
        catch (IllegalArgumentException expected) { assertTrue(expected.getMessage().contains("nhóm con")); }

        String childId = savedChild.getId().toString();
        assertTrue(groups.saveObject(json.readValue("{\"id\":" + childId + ",\"name\":\"Reading 2\"}", TopicCategoryDto.class)));
        assertEquals(category.getId(), manager.find(TopicCategory.class, savedChild.getId()).getParent().getId());
        assertTrue(groups.saveObject(json.readValue("{\"id\":" + childId + ",\"name\":\"Reading 2\",\"parentId\":null}", TopicCategoryDto.class)));
        manager.flush(); manager.clear();
        assertNull(manager.find(TopicCategory.class, savedChild.getId()).getParent());

        Topic hiddenLesson = topic("Hidden lesson");
        hiddenLesson.setIsShow(false);
        hiddenLesson.setTopicCategory(manager.find(TopicCategory.class, savedChild.getId()));
        manager.flush();
        try { groups.deleteObject(savedChild.getId()); fail("A group with a hidden lesson cannot be deleted"); }
        catch (IllegalArgumentException expected) { assertTrue(expected.getMessage().contains("còn bài từ vựng")); }
        hiddenLesson.setTopicCategory(null);
        assertTrue(groups.deleteObject(savedChild.getId()));
        manager.flush();
        assertNull(manager.find(TopicCategory.class, savedChild.getId()));
        assertNotNull(manager.find(Topic.class, hiddenLesson.getId()));
    }

    @Test public void userAndViewerEachOwnTheirFolderTreeWhileTheClassCatalogStaysShared() throws Exception {
        TopicCategoryServiceImpl groups = categoryService();
        com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
        TopicCategoryDto personal = json.readValue("{\"personalLibrary\":true}", TopicCategoryDto.class);
        login(owner, "ROLE_USER");
        assertEquals(0, groups.getPageObject(personal, 1, 10).getTotalElements());
        TopicCategoryDto folder = new TopicCategoryDto(); folder.setName("My folder");
        assertTrue(groups.saveObject(folder));
        TopicCategoryDto userFolder = groups.getPageObject(personal, 1, 10).getContent().get(0);
        assertTrue(userFolder.isPersonal());
        assertEquals(owner.getId(), manager.find(TopicCategory.class, userFolder.getId()).getOwnerId());

        User viewer = new User(); viewer.setUsername("viewer"); viewer.setEmail("viewer@example.test");
        viewer.setPassword("unused"); manager.persist(viewer);
        login(viewer, "ROLE_VIEWER");
        assertEquals(0, groups.getPageObject(personal, 1, 10).getTotalElements());
        assertNull(groups.getObjectById(userFolder.getId()));
        assertFalse(groups.deleteObject(userFolder.getId()));
        try { groups.saveObject(userFolder); fail("Viewer cannot rename another user's folder"); }
        catch (IllegalArgumentException expected) { }
        folder.setParentId(category.getId());
        try { groups.saveObject(folder); fail("Viewer cannot create a child inside a shared folder"); }
        catch (IllegalArgumentException expected) { }
        folder.setParentId(userFolder.getId());
        try { groups.saveObject(folder); fail("Viewer cannot create a child in another user's folder"); }
        catch (IllegalArgumentException expected) { }
        folder.setParentId(null);
        assertTrue(groups.saveObject(folder));
        TopicCategoryDto viewerFolder = groups.getPageObject(personal, 1, 10).getContent().get(0);
        assertNotEquals(userFolder.getId(), viewerFolder.getId());
        folder.setParentId(viewerFolder.getId()); folder.setName("Child");
        assertTrue(groups.saveObject(folder));
        assertEquals(2, groups.getPageObject(personal, 1, 1).getTotalElements());
        assertEquals(viewerFolder.getId(), groups.getPageObject(personal, 2, 1).getContent().get(0).getParentId());
        assertEquals(3, groups.getPageObject(new TopicCategoryDto(), 1, 10).getTotalElements());

        EnrolmentClassServiceImpl classes = new EnrolmentClassServiceImpl();
        ReflectionTestUtils.setField(classes, "topicCategoryRepository", ReflectionTestUtils.getField(groups, "topicCategoryRepository"));
        assertEquals(Collections.singletonList(category.getId()), classes.getScheduleTopicCategories().stream()
                .map(TopicCategoryDto::getId).collect(Collectors.toList()));
        login(owner, "ROLE_USER");
        assertNull(groups.getObjectById(viewerFolder.getId()));
    }

    @Test public void lessonPageFiltersDirectGroupAndKeepsUncategorizedLessonsReachable() {
        TopicCategory child = new TopicCategory(); child.setName("Reading"); child.setParent(manager.find(TopicCategory.class, category.getId())); manager.persist(child);
        Topic uncategorized = topic("Old lesson"); uncategorized.setTopicCategory(null);
        Topic nested = topic("Nested lesson"); nested.setTopicCategory(child);
        manager.flush(); manager.clear();
        login(owner, "ROLE_ADMIN");
        TopicServiceImpl lessons = new TopicServiceImpl();
        ReflectionTestUtils.setField(lessons, "manager", manager);
        TopicCategoryVisibilityService visibility = mock(TopicCategoryVisibilityService.class);
        when(visibility.getAllowedCategoryIdsForCurrentStudent()).thenReturn(null);
        ReflectionTestUtils.setField(lessons, "topicCategoryVisibilityService", visibility);

        TopicDto filter = new TopicDto(); filter.setUserId(owner.getId()); filter.setTopicCategory(new TopicCategoryDto(category));
        assertEquals(2, lessons.getPageObject(filter, 1, 20).getTotalElements());
        filter.setTopicCategory(new TopicCategoryDto(child));
        assertEquals("Nested lesson", lessons.getPageObject(filter, 1, 20).getContent().get(0).getName());
        filter.setTopicCategory(null); filter.setWithoutCategory(true);
        assertEquals(Collections.singletonList("Old lesson"), lessons.getPageObject(filter, 1, 20).getContent().stream()
                .map(TopicDto::getName).collect(Collectors.toList()));
    }
    @Test public void dailyLibraryAndLegacyPickerUseSharedQueriesWithoutSourceOrReviewBounds() throws Exception {
        for (long id : Arrays.asList(6L, 11L)) {
            if (manager.find(QuestionType.class, id) == null) {
                manager.createNativeQuery("insert into tbl_question_type (id, name, create_date, created_by) values (" + id + ", 'Test type', CURRENT_TIMESTAMP, 'test')").executeUpdate();
            }
        }
        QuestionType dailyType = manager.find(QuestionType.class, 11L), cardType = manager.find(QuestionType.class, 6L);
        Question shared = question("Shared daily", 7, "DAILY_LISTENING"); shared.setQuestionType(dailyType); shared.setQuestion("Shared daily"); shared.setUser(owner); shared.setTimeReviewd(142);
        shared.setPronounce("https://school.test/audio.mp3"); shared.setMotherTongue("Shared transcript");
        Question hidden = question("Hidden daily", 8, "DAILY_LISTENING"); hidden.setQuestionType(dailyType);
        Question unpublished = question("Draft daily", 6, "DAILY_LISTENING"); unpublished.setQuestionType(dailyType);
        Question old = question("Legacy listening", 5, null); old.setQuestionType(cardType); old.setTimeReviewd(142); old.setQuestion("Legacy listening");
        old.setPronounce("https://school.test/old.mp3"); old.setMotherTongue("Old transcript");
        Question unmarked = question("Legacy unmarked", 1, null); unmarked.setQuestionType(cardType); unmarked.setQuestion("Legacy unmarked");
        unmarked.setPronounce("https://school.test/unmarked.mp3"); unmarked.setMotherTongue("Unmarked transcript");
        manager.flush();
        com.globits.richy.service.impl.DailyListeningServiceImpl daily = new com.globits.richy.service.impl.DailyListeningServiceImpl();
        ReflectionTestUtils.setField(daily, "manager", manager);
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(owner, "",
                Collections.singletonList(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))));
        QuestionDto search = new QuestionDto(); search.setUserId(-1L); search.setLower(500); search.setUpper(0);
        Page<QuestionDto> page = daily.list(search, 1, 12, false);
        assertEquals(1, page.getTotalElements()); assertEquals(shared.getId(), page.getContent().get(0).getId());
        assertEquals(142, page.getContent().get(0).getTimeReviewd());
        search.setStatus(9); assertEquals(2, daily.list(search, 1, 12, false).getTotalElements());
        assertEquals(1, daily.list(search, 2, 1, false).getContent().size());
        search.setTestSort("NAME_ASC");
        assertEquals(unpublished.getId(), daily.list(search, 1, 1, false).getContent().get(0).getId());
        assertEquals(shared.getId(), daily.list(search, 2, 1, false).getContent().get(0).getId());
        search.setTestSort("NAME_DESC");
        assertEquals(shared.getId(), daily.list(search, 1, 1, false).getContent().get(0).getId());
        search.setTestSort(null);
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(owner, "",
                Collections.singletonList(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_VIEWER"))));
        try { daily.list(search, 1, 12, false); fail("Students cannot request drafts"); } catch (org.springframework.security.access.AccessDeniedException expected) {}
        search.setStatus(7); assertEquals(1, daily.list(search, 1, 12, false).getTotalElements());
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(owner, "",
                Collections.singletonList(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))));
        search.setStatus(3); page = daily.list(search, 1, 1, true); assertEquals(2, page.getTotalElements()); assertEquals(1, page.getContent().size());
        search.setTextSearch("unmarked"); assertEquals(unmarked.getId(), daily.list(search, 1, 20, true).getContent().get(0).getId());
        com.globits.richy.repository.QuestionTypeRepository types = mock(com.globits.richy.repository.QuestionTypeRepository.class);
        when(types.getOne(11L)).thenReturn(dailyType); ReflectionTestUtils.setField(service, "questionTypeRepository", types);
        QuestionDto ielts = new QuestionDto(); ielts.setStatus(7); ielts.setLower(0); ielts.setUpper(Integer.MAX_VALUE);
        QuestionTypeDto kind = new QuestionTypeDto(); kind.setId(11L); ielts.setQuestionType(kind);
        for (boolean listening : Arrays.asList(true, false)) { ielts.setListeningTest(listening); assertEquals(0, service.getPageObjectForTests(ielts, 1, 20).getTotalElements()); }
        String homeworkCatalog = QuestionRepository.class.getMethod("findPublishedIeltsTests").getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        assertEquals(0, manager.createQuery(homeworkCatalog).getResultList().size());
        TestFolder root = new TestFolder(); root.setName("Daily"); root.setTestMode("DAILY_LISTENING"); root.setOwner(owner); manager.persist(root);
        TestFolder child = new TestFolder(); child.setName("Week 1"); child.setTestMode("DAILY_LISTENING"); child.setOwner(owner); child.setParent(root); manager.persist(child);
        shared.setTestFolder(child); manager.flush();
        com.globits.richy.repository.TestFolderRepository folderRepository = mock(com.globits.richy.repository.TestFolderRepository.class);
        when(folderRepository.findOne(root.getId())).thenReturn(root);
        com.globits.richy.service.impl.TestFolderServiceImpl folderService = mock(com.globits.richy.service.impl.TestFolderServiceImpl.class);
        when(folderService.descendantIds(root.getId(), false)).thenReturn(Collections.singletonList(root.getId()));
        when(folderService.descendantIds(root.getId(), true)).thenReturn(Arrays.asList(root.getId(), child.getId()));
        ReflectionTestUtils.setField(daily, "folders", folderRepository); ReflectionTestUtils.setField(daily, "folderService", folderService);
        search = new QuestionDto(); search.setWithoutTestFolder(true); assertEquals(0, daily.list(search, 1, 12, false).getTotalElements());
        search.setWithoutTestFolder(false); search.setTestFolderId(root.getId()); search.setIncludeSubfolders(false); assertEquals(0, daily.list(search, 1, 12, false).getTotalElements());
        search.setIncludeSubfolders(true); assertEquals(1, daily.list(search, 1, 12, false).getTotalElements());
        TestResult history = new TestResult(); history.setUser(manager.find(User.class, owner.getId())); history.setTestType(3); history.setSourceQuestionId(old.getId()); manager.persist(history);
        LearningDraft draft = new LearningDraft(); draft.setUser(owner); draft.setDraftKey("daily-listening-progress:v1:" + owner.getId() + ":" + old.getId());
        draft.setDraftType("DAILY_LISTENING"); draft.setPayload("{\"card\":{\"id\":" + old.getId() + "}}"); draft.setSavedAt(1L); manager.persist(draft);
        QuestionRepository questions = mock(QuestionRepository.class); when(questions.findOne(old.getId())).thenReturn(old);
        when(questions.save(old)).thenReturn(old); when(types.findOne(11L)).thenReturn(dailyType);
        ReflectionTestUtils.setField(daily, "questions", questions); ReflectionTestUtils.setField(daily, "questionTypes", types);
        Long oldId = old.getId(); String payload = draft.getPayload(); daily.migrate(oldId); manager.flush(); manager.clear();
        assertEquals("DAILY_LISTENING", manager.find(Question.class, oldId).getTestFormat());
        assertEquals(oldId, manager.find(TestResult.class, history.getId()).getSourceQuestionId());
        assertEquals(payload, manager.find(LearningDraft.class, draft.getId()).getPayload());
        assertEquals(2, daily.list(new QuestionDto(), 1, 12, false).getTotalElements());
        assertEquals(1, daily.list(new QuestionDto(), 1, 12, true).getTotalElements());
    }
    @Test public void assignmentListeningCatalogKeepsFoldersAndTopicsAndExcludesUnpublishedTests() throws Exception {
        for (long id : new long[] {6L, 11L}) {
            if (manager.find(QuestionType.class, id) == null) {
                manager.createNativeQuery("insert into tbl_question_type (id, name, create_date, created_by) values ("
                        + id + ", 'Assignment kind', CURRENT_TIMESTAMP, 'test')").executeUpdate();
            }
        }
        QuestionType dailyType = manager.find(QuestionType.class, 11L);
        TestFolder folder = new TestFolder(); folder.setName("Daily practice"); folder.setTestMode("DAILY_LISTENING"); folder.setOwner(owner); manager.persist(folder);
        Question published = question("Published Daily", 7, "DAILY_LISTENING"); published.setQuestionType(dailyType); published.setTestFolder(folder); link(published, topic);
        Question draft = question("Draft Daily", 6, "DAILY_LISTENING"); draft.setQuestionType(dailyType); link(draft, topic);
        Question hidden = question("Hidden Daily", 8, "DAILY_LISTENING"); hidden.setQuestionType(dailyType); link(hidden, topic);
        Question legacy = question(null, 3, null); legacy.setQuestion("Old Track"); legacy.setQuestionType(manager.find(QuestionType.class, 6L)); link(legacy, topic);
        manager.flush();
        String catalogQuery = QuestionRepository.class.getMethod("findAssignableDailyListeningTests")
                .getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        String topicQuery = QuestionTopicRepository.class.getMethod("findAssignableDailyListeningTopicIds")
                .getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        QuestionRepository questions = mock(QuestionRepository.class);
        when(questions.findAssignableDailyListeningTests()).thenReturn(manager.createQuery(catalogQuery, QuestionForTestsDto.class).getResultList());
        QuestionTopicRepository links = mock(QuestionTopicRepository.class);
        when(links.findAssignableDailyListeningTopicIds()).thenReturn(manager.createQuery(topicQuery, Object[].class).getResultList());
        EnrolmentClassServiceImpl assignments = new EnrolmentClassServiceImpl();
        ReflectionTestUtils.setField(assignments, "questionRepository", questions); ReflectionTestUtils.setField(assignments, "questionTopicRepository", links);
        List<QuestionForTestsDto> catalog = assignments.getAssignableDailyListeningTests();
        assertEquals(new HashSet<String>(Arrays.asList("Published Daily", "Old Track")), catalog.stream().map(QuestionForTestsDto::getTitle).collect(Collectors.toSet()));
        QuestionForTestsDto selected = catalog.stream().filter(item -> item.getId().equals(published.getId())).findFirst().get();
        assertEquals(folder.getId(), selected.getTestFolder().getId()); assertEquals(topic.getId(), selected.getTopics().get(0).getId());
        when(questions.findOne(published.getId())).thenReturn(published);
        when(questions.findOne(draft.getId())).thenReturn(draft);
        when(links.findQuestionIdsByTopicId(topic.getId())).thenReturn(Arrays.asList(published.getId(), draft.getId()));
        com.globits.richy.repository.TopicRepository topicRepository = mock(com.globits.richy.repository.TopicRepository.class);
        when(topicRepository.findOne(topic.getId())).thenReturn(topic); ReflectionTestUtils.setField(assignments, "topicRepository", topicRepository);
        List<QuestionForGamesDto> eligible = assignments.getScheduleListeningItems(topic.getId());
        assertEquals(1, eligible.size()); assertEquals("Published Daily", eligible.get(0).getQuestion());

        ReflectionTestUtils.setField(assignments, "teamEntityManager", manager);
        TestFolder child = new TestFolder();
        child.setName("Wimpy 1"); child.setParent(folder); child.setTestMode("DAILY_LISTENING"); child.setOwner(owner);
        manager.persist(child);
        com.globits.richy.service.impl.TestFolderServiceImpl folders = mock(com.globits.richy.service.impl.TestFolderServiceImpl.class);
        when(folders.descendantIds(folder.getId(), true)).thenReturn(Arrays.asList(folder.getId(), child.getId()));
        ReflectionTestUtils.setField(assignments, "testFolderService", folders);
        Topic hiddenTopic = topic("Hidden topic"); hiddenTopic.setIsShow(false); link(published, hiddenTopic);
        for (int i = 1; i <= 51; i++) {
            Question item = question(String.format("Track %02d", i), 7, "DAILY_LISTENING");
            item.setQuestionType(dailyType); item.setTestFolder(child);
        }
        manager.flush();

        List<AssignmentExerciseItemDto> root = assignments.getAssignableExercisePage("DAILY_LISTENING", null, "", 1, null).getContent();
        assertEquals(Collections.singletonList(legacy.getId()), root.stream().map(AssignmentExerciseItemDto::getId).collect(Collectors.toList()));
        List<AssignmentExerciseItemDto> direct = assignments.getAssignableExercisePage("DAILY_LISTENING", folder.getId(), "", 1, null).getContent();
        assertEquals(1, direct.size());
        assertEquals(published.getId(), direct.get(0).getId());
        assertEquals(1, direct.get(0).getTopics().size());
        assertEquals(topic.getName(), direct.get(0).getTopics().get(0).getName());
        assertEquals(category.getId(), direct.get(0).getTopics().get(0).getCategoryId());

        org.springframework.data.domain.Slice<AssignmentExerciseItemDto> first =
                assignments.getAssignableExercisePage("DAILY_LISTENING", folder.getId(), "TRACK", 1, null);
        assertEquals(50, first.getNumberOfElements());
        assertTrue(first.hasNext());
        assertEquals("Track 01", first.getContent().get(0).getTitle());
        org.springframework.data.domain.Slice<AssignmentExerciseItemDto> second =
                assignments.getAssignableExercisePage("DAILY_LISTENING", folder.getId(), "TRACK", 2, null);
        assertFalse(second.hasNext());
        assertEquals(1, second.getNumberOfElements());
        assertEquals("Track 51", second.getContent().get(0).getTitle());
        assertEquals(second.getContent().get(0).getId(), assignments.getAssignableExercisePage("DAILY_LISTENING", null, "", 1,
                second.getContent().get(0).getId()).getContent().get(0).getId());
        assertEquals(legacy.getId(), assignments.getAssignableExercisePage("DAILY_LISTENING", null, "old track", 1, null).getContent().get(0).getId());
        assertTrue(assignments.getAssignableExercisePage("DAILY_LISTENING", null, "Track %", 1, null).getContent().isEmpty());
        assertTrue(assignments.getAssignableExercisePage("DAILY_LISTENING", null, "", 1, draft.getId()).getContent().isEmpty());
    }

    @Test public void assignmentPagesFilterAllIeltsModesAndKeepWritingTaskAvailability() {
        if (manager.find(QuestionType.class, 11L) == null) {
            manager.createNativeQuery("insert into tbl_question_type (id, name, create_date, created_by) "
                    + "values (11, 'IELTS', CURRENT_TIMESTAMP, 'test')").executeUpdate();
        }
        QuestionType ielts = manager.find(QuestionType.class, 11L);
        TestFolder folder = new TestFolder();
        folder.setName("Assignment folder"); folder.setTestMode("COMPREHENSIVE"); folder.setOwner(owner);
        manager.persist(folder);
        Question reading = question("Legacy Reading", 7, null); reading.setQuestionType(ielts);
        Question listening = question("Legacy Listening", 7, null); listening.setQuestionType(ielts); listening.setPronounce("test.mp3");
        Question writing = question("Task 2 only", 7, "WRITING"); writing.setQuestionType(ielts);
        Question writingPart = question(null, 7, null); writingPart.setParent(writing);
        Question task2 = question(null, 7, null); task2.setParent(writingPart); task2.setType(17);
        Question comprehensive = question("Practice", 7, "COMPREHENSIVE"); comprehensive.setQuestionType(ielts); comprehensive.setTestFolder(folder);
        Question hidden = question("Hidden", 8, "COMPREHENSIVE"); hidden.setQuestionType(ielts); hidden.setTestFolder(folder);
        manager.flush();
        EnrolmentClassServiceImpl assignments = new EnrolmentClassServiceImpl();
        ReflectionTestUtils.setField(assignments, "teamEntityManager", manager);
        assertEquals(reading.getId(), assignments.getAssignableExercisePage("READING", null, "legacy", 1, null).getContent().get(0).getId());
        assertEquals(listening.getId(), assignments.getAssignableExercisePage("LISTENING", null, "legacy", 1, null).getContent().get(0).getId());
        assertTrue(assignments.getAssignableExercisePage("LISTENING", null, "", 1, reading.getId()).getContent().isEmpty());
        AssignmentExerciseItemDto selected = assignments.getAssignableExercisePage("WRITING", null, "", 1, writing.getId()).getContent().get(0);
        assertFalse(selected.isHasWritingTask1());
        assertTrue(selected.isHasWritingTask2());
        List<AssignmentExerciseItemDto> inFolder = assignments.getAssignableExercisePage("COMPREHENSIVE", folder.getId(), "", 1, null).getContent();
        assertEquals(Collections.singletonList(comprehensive.getId()), inFolder.stream().map(AssignmentExerciseItemDto::getId).collect(Collectors.toList()));
        assertTrue(assignments.getAssignableExercisePage("COMPREHENSIVE", null, "", 1, hidden.getId()).getContent().isEmpty());
    }

    private Question question(String title, int status, String format) {
        Question value = new Question(); value.setTitle(title); value.setQuestionType(type); value.setStatus(status);
        value.setTestFormat(format); value.setOrdinalNumber(1); manager.persist(value); return value;
    }
    private void link(Question question, Topic topic) { QuestionTopic link = new QuestionTopic(); link.setQuestion(question); link.setTopic(topic); manager.persist(link); }
    private QuestionDto filter(int status) {
        QuestionDto dto = new QuestionDto(); dto.setLower(0); dto.setUpper(100); dto.setStatus(status); dto.setTestFormat("COMPREHENSIVE");
        QuestionTypeDto kind = new QuestionTypeDto(); kind.setId(type.getId()); dto.setQuestionType(kind); return dto;
    }
    private void expect(QuestionDto dto, String... titles) {
        Page<QuestionForTestsDto> page = service.getPageObjectForTests(dto, 1, 100);
        assertEquals(new HashSet<String>(Arrays.asList(titles)), page.getContent().stream().map(QuestionForTestsDto::getTitle).collect(Collectors.toSet()));
        assertEquals(titles.length, page.getTotalElements());
    }
    private Question writingTest(String title, int status, QuestionType kind, int... tasks) {
        Question root = question(title, status, "WRITING"); root.setQuestionType(kind);
        Question part = question(title + " passage", 7, null); part.setParent(root);
        for (int task : tasks) {
            Question pack = question(title + " task " + task, 7, null);
            pack.setParent(part); pack.setType(task == 1 ? 16 : 17);
        }
        return root;
    }
    @Test public void scheduleCatalogDetectsAvailableWritingTasksUsingTheRealQueries() throws Exception {
        QuestionType kind = manager.find(QuestionType.class, 11L);
        if (kind == null) {
            manager.createNativeQuery("insert into tbl_question_type (id, name, create_date, created_by) "
                + "values (11, 'Published tests', CURRENT_TIMESTAMP, 'test')").executeUpdate();
            kind = manager.find(QuestionType.class, 11L);
        }
        Question task1 = writingTest("Task 1 only", 7, kind, 1, 1);
        writingTest("Task 2 only", 7, kind, 2); writingTest("Both tasks", 7, kind, 1, 2);
        writingTest("Draft writing", 6, kind, 1); writingTest("Hidden writing", 8, kind, 2);
        link(task1, topic); manager.flush(); manager.clear();

        String catalogQuery = QuestionRepository.class.getMethod("findPublishedIeltsTests")
            .getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        String partsQuery = QuestionRepository.class.getMethod("findPublishedWritingTaskTypes")
            .getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        String topicsQuery = QuestionTopicRepository.class.getMethod("findPublishedTestTopicIds")
            .getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        List<Object[]> parts = manager.createQuery(partsQuery, Object[].class).getResultList();
        assertEquals(4, parts.size()); // Duplicate packages do not duplicate task choices.
        QuestionRepository questions = mock(QuestionRepository.class);
        QuestionTopicRepository topics = mock(QuestionTopicRepository.class);
        when(questions.findPublishedIeltsTests()).thenReturn(manager.createQuery(catalogQuery, QuestionForTestsDto.class).getResultList());
        when(questions.findPublishedWritingTaskTypes()).thenReturn(parts);
        when(topics.findPublishedTestTopicIds()).thenReturn(manager.createQuery(topicsQuery, Object[].class).getResultList());
        EnrolmentClassServiceImpl schedules = new EnrolmentClassServiceImpl();
        ReflectionTestUtils.setField(schedules, "questionRepository", questions);
        ReflectionTestUtils.setField(schedules, "questionTopicRepository", topics);
        Map<String, QuestionForTestsDto> catalog = schedules.getAssignableIeltsTests().stream()
            .collect(Collectors.toMap(QuestionForTestsDto::getTitle, item -> item));
        assertEquals(3, catalog.size());
        assertTrue(catalog.get("Task 1 only").isHasWritingTask1()); assertFalse(catalog.get("Task 1 only").isHasWritingTask2());
        assertFalse(catalog.get("Task 2 only").isHasWritingTask1()); assertTrue(catalog.get("Task 2 only").isHasWritingTask2());
        assertTrue(catalog.get("Both tasks").isHasWritingTask1()); assertTrue(catalog.get("Both tasks").isHasWritingTask2());
        assertEquals(topic.getId(), catalog.get("Task 1 only").getTopics().get(0).getId());
    }
    @Test public void allPublishedTestsIncludeTaggedAndStandaloneTests() { expect(filter(7), "Tagged", "Standalone"); }
    @Test public void folderSearchSupportsDirectChildrenDescendantsUnfiledAndPaging() throws Exception {
        TestFolder root = new TestFolder(); root.setName("Practice"); root.setOwner(owner); manager.persist(root);
        TestFolder child = new TestFolder(); child.setName("Week 1"); child.setOwner(owner); child.setParent(root); manager.persist(child);
        Question direct = question("Root lesson", 7, "COMPREHENSIVE"); direct.setTestFolder(root);
        Question nested = question("Child lesson", 7, "COMPREHENSIVE"); nested.setTestFolder(child);
        question("Hidden lesson", 8, "COMPREHENSIVE").setTestFolder(root);
        manager.flush();
        com.globits.richy.repository.TestFolderRepository repository = mock(com.globits.richy.repository.TestFolderRepository.class);
        when(repository.findOne(root.getId())).thenReturn(root);
        when(repository.findAll()).thenReturn(Arrays.asList(root, child));
        com.globits.richy.service.impl.TestFolderServiceImpl folders = new com.globits.richy.service.impl.TestFolderServiceImpl();
        ReflectionTestUtils.setField(folders, "repository", repository); ReflectionTestUtils.setField(service, "testFolderService", folders);
        QuestionDto dto = filter(7); dto.setTestFolderId(root.getId()); dto.setIncludeSubfolders(false); expect(dto, "Root lesson");
        dto.setIncludeSubfolders(true); expect(dto, "Root lesson", "Child lesson");
        Page<QuestionForTestsDto> first = service.getPageObjectForTests(dto, 1, 1), second = service.getPageObjectForTests(dto, 2, 1);
        assertEquals(2, first.getTotalElements()); assertEquals(2, second.getTotalElements());
        assertNotEquals(first.getContent().get(0).getId(), second.getContent().get(0).getId());
        assertNotNull(first.getContent().get(0).getTestFolder());
        dto.setTestFolderId(null); dto.setWithoutTestFolder(true); expect(dto, "Tagged", "Standalone");
        dto.setWithoutTestFolder(false); dto.setTestFolderId(999L); expect(dto);
        assertEquals(child.getId(), new QuestionDto(nested).getTestFolderId());
        QuestionType assignmentKind = manager.find(QuestionType.class, 11L);
        if (assignmentKind == null) {
            manager.createNativeQuery("insert into tbl_question_type (id, name, create_date, created_by) values (11, 'Published tests', CURRENT_TIMESTAMP, 'test')").executeUpdate();
            assignmentKind = manager.find(QuestionType.class, 11L);
        }
        direct.setQuestionType(assignmentKind); nested.setQuestionType(assignmentKind);
        question("Unfiled assignment", 7, "COMPREHENSIVE").setQuestionType(assignmentKind);
        manager.flush();
        String query = QuestionRepository.class.getMethod("findPublishedIeltsTests").getAnnotation(org.springframework.data.jpa.repository.Query.class).value();
        List<QuestionForTestsDto> assignments = manager.createQuery(query, QuestionForTestsDto.class).getResultList();
        assertTrue(assignments.stream().anyMatch(test -> test.getId().equals(direct.getId()) && test.getTestFolder().getId().equals(root.getId())));
        assertTrue(assignments.stream().anyMatch(test -> "Unfiled assignment".equals(test.getTitle()) && test.getTestFolder() == null));
    }
    @Test public void videoAndQuestionCuesSurviveRecursiveSaveReloadAndDtoMapping() {
        Question root = question("Video lesson", 6, "COMPREHENSIVE");
        QuestionDto input = new QuestionDto(), passage = new QuestionDto(), pack = new QuestionDto(), cue = new QuestionDto();
        passage.setOrdinalNumber(1); passage.setVideoUrl("https://youtu.be/M7lc1UVf-VE");
        pack.setOrdinalNumber(1); pack.setType(1);
        cue.setOrdinalNumber(1); cue.setVideoTimeSeconds(90); cue.setQuestion("What happened?");
        pack.setSubQuestions(Collections.singletonList(cue)); passage.setSubQuestions(Collections.singletonList(pack));
        input.setSubQuestions(Collections.singletonList(passage));
        service.setListSubQuestions(input, root, org.joda.time.LocalDateTime.now(), "test");
        manager.flush(); manager.clear();
        Question loaded = manager.find(Question.class, root.getId());
        QuestionDto dto = new QuestionDto(loaded);
        assertEquals("https://youtu.be/M7lc1UVf-VE", dto.getSubQuestions().get(0).getVideoUrl());
        assertEquals(Integer.valueOf(90), dto.getSubQuestions().get(0).getSubQuestions().get(0).getSubQuestions().get(0).getVideoTimeSeconds());
        // Updating an existing cue uses the same recursive service path.
        QuestionDto savedCue = dto.getSubQuestions().get(0).getSubQuestions().get(0).getSubQuestions().get(0);
        savedCue.setVideoTimeSeconds(120);
        QuestionRepository questions = mock(QuestionRepository.class);
        when(questions.findOne(org.mockito.Matchers.anyLong())).thenAnswer(invocation -> manager.find(Question.class, (Long) invocation.getArguments()[0]));
        ReflectionTestUtils.setField(service, "questionRepository", questions);
        service.setListSubQuestions(dto, loaded, org.joda.time.LocalDateTime.now(), "test");
        manager.flush(); manager.clear();
        dto = new QuestionDto(manager.find(Question.class, root.getId()));
        assertEquals(Integer.valueOf(120), dto.getSubQuestions().get(0).getSubQuestions().get(0).getSubQuestions().get(0).getVideoTimeSeconds());
    }
    @Test public void fullSavePersistsFiftyImportedVideoQuestionsAndAnswersWithoutATopic() {
        TestFolder folder = new TestFolder(); folder.setName("Videos"); folder.setOwner(owner); manager.persist(folder);
        com.globits.richy.repository.TestFolderRepository folderRepository = mock(com.globits.richy.repository.TestFolderRepository.class);
        when(folderRepository.findOne(folder.getId())).thenReturn(folder); ReflectionTestUtils.setField(service, "testFolderRepository", folderRepository);
        QuestionRepository questions = mock(QuestionRepository.class);
        when(questions.save(org.mockito.Matchers.any(Question.class))).thenAnswer(invocation -> {
            Question value = (Question) invocation.getArguments()[0];
            manager.persist(value); return value;
        });
        com.globits.richy.repository.AnswerRepository answers = mock(com.globits.richy.repository.AnswerRepository.class);
        when(answers.save(org.mockito.Matchers.any(Answer.class))).thenAnswer(invocation -> {
            Answer value = (Answer) invocation.getArguments()[0];
            manager.persist(value); return value;
        });
        com.globits.security.repository.UserRepository users = mock(com.globits.security.repository.UserRepository.class);
        when(users.getOne(owner.getId())).thenReturn(manager.find(User.class, owner.getId()));
        ReflectionTestUtils.setField(service, "questionRepository", questions);
        ReflectionTestUtils.setField(service, "answerRepository", answers);
        ReflectionTestUtils.setField(service, "userRepository", users);
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
            new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(owner, "unused",
                Collections.singletonList(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))));
        try {
            QuestionDto input = new QuestionDto();
            input.setTitle("Video quiz with 50 questions"); input.setStatus(6); input.setType(0);
            input.setOrdinalNumber(1); input.setTestFormat("COMPREHENSIVE"); input.setUserId(owner.getId());
            input.setTestFolderId(folder.getId());
            QuestionTopicDto oldTopic = new QuestionTopicDto(); oldTopic.setTopic(new TopicDto(topic));
            input.setQuestionTopics(Collections.singletonList(oldTopic));
            QuestionTypeDto kind = new QuestionTypeDto(type); input.setQuestionType(kind);
            List<QuestionDto> parts = new ArrayList<>();
            for (int i = 1; i <= 3; i++) {
                QuestionDto part = new QuestionDto(); part.setQuestionType(kind); part.setOrdinalNumber(i);
                part.setQuestion(""); part.setSubQuestions(new ArrayList<>()); parts.add(part);
            }
            parts.get(0).setVideoUrl("https://youtu.be/M7lc1UVf-VE");
            QuestionDto pack = new QuestionDto(); pack.setQuestionType(kind); pack.setOrdinalNumber(1);
            pack.setType(1); pack.setQuestion("Choose one answer."); pack.setSubQuestions(new ArrayList<>());
            for (int i = 1; i <= 50; i++) {
                QuestionDto cue = new QuestionDto(); cue.setQuestionType(kind); cue.setOrdinalNumber(i);
                cue.setQuestion("Video question " + i); cue.setVideoTimeSeconds(i * 5);
                List<QuestionAnswerDto> options = new ArrayList<>();
                for (int j = 1; j <= 4; j++) {
                    QuestionAnswerDto option = new QuestionAnswerDto(); AnswerDto answer = new AnswerDto();
                    answer.setAnswer("Option " + j); option.setAnswer(answer); option.setCorrect(j == 2);
                    option.setOrdinalNumberQuestionAnswer(j); options.add(option);
                }
                cue.setQuestionAnswers(options); pack.getSubQuestions().add(cue);
            }
            parts.get(0).getSubQuestions().add(pack); input.setSubQuestions(parts);
            QuestionDto saved = service.saveObject(input); assertNotNull(saved.getId());
            manager.flush(); manager.clear();
            QuestionDto loaded = new QuestionDto(manager.find(Question.class, saved.getId()));
            assertEquals(6, loaded.getStatus()); assertEquals("COMPREHENSIVE", loaded.getTestFormat());
            assertEquals(folder.getId(), loaded.getTestFolderId()); assertEquals("Videos", loaded.getTestFolder().getName());
            assertTrue(loaded.getQuestionTopics() == null || loaded.getQuestionTopics().isEmpty());
            assertEquals("https://youtu.be/M7lc1UVf-VE", loaded.getSubQuestions().get(0).getVideoUrl());
            List<QuestionDto> cues = loaded.getSubQuestions().get(0).getSubQuestions().get(0).getSubQuestions();
            assertEquals(50, cues.size());
            for (QuestionDto cue : cues) {
                assertEquals(Integer.valueOf(cue.getOrdinalNumber() * 5), cue.getVideoTimeSeconds());
                assertEquals(4, cue.getQuestionAnswers().size());
                assertEquals(1, cue.getQuestionAnswers().stream().filter(QuestionAnswerDto::isCorrect).count());
            }
        } finally {
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
        }
    }
    @Test public void ieltsFullSavesPersistMatchingFoldersAndRejectAnotherTestMode() {
        com.globits.richy.repository.TestFolderRepository folders = mock(com.globits.richy.repository.TestFolderRepository.class);
        QuestionRepository questions = mock(QuestionRepository.class);
        when(questions.save(org.mockito.Matchers.any(Question.class))).thenAnswer(call -> {
            Question value = (Question) call.getArguments()[0]; manager.persist(value); return value;
        });
        com.globits.security.repository.UserRepository users = mock(com.globits.security.repository.UserRepository.class);
        when(users.getOne(owner.getId())).thenReturn(owner);
        ReflectionTestUtils.setField(service, "testFolderRepository", folders);
        ReflectionTestUtils.setField(service, "questionRepository", questions); ReflectionTestUtils.setField(service, "userRepository", users);
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
            new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(owner, "unused",
                Collections.singletonList(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"))));
        try {
            for (String mode : Arrays.asList("READING", "LISTENING", "WRITING")) {
                TestFolder folder = new TestFolder(); folder.setName(mode); folder.setTestMode(mode); folder.setOwner(owner); manager.persist(folder);
                when(folders.findOne(folder.getId())).thenReturn(folder);
                QuestionDto input = new QuestionDto(); input.setTitle(mode + " lesson"); input.setStatus(6); input.setOrdinalNumber(1);
                input.setQuestionType(new QuestionTypeDto(type)); input.setUserId(owner.getId()); input.setTestFolderId(folder.getId());
                input.setTestFormat(mode); input.setPronounce(null);
                QuestionDto saved = service.saveObject(input); assertNotNull(saved.getId()); manager.flush();
                assertEquals(folder.getId(), manager.find(Question.class, saved.getId()).getTestFolder().getId());
                input.setId(null); input.setTestFormat("COMPREHENSIVE");
                assertNull(service.saveObject(input).getId());
            }
        } finally { org.springframework.security.core.context.SecurityContextHolder.clearContext(); }
    }
    @Test public void ieltsCatalogRecognizesExplicitTypesAndLegacyAudioDiscriminator() {
        question("Reading typed", 7, "READING"); question("Listening draft", 6, "LISTENING");
        question("Listening typed", 7, "LISTENING"); question("Legacy listening", 7, null).setPronounce("audio.mp3");
        QuestionDto dto = filter(7); dto.setTestFormat(null); dto.setListeningTest(true);
        expect(dto, "Listening typed", "Legacy listening");
        dto.setStatus(9); expect(dto, "Listening typed", "Listening draft", "Legacy listening");
        dto.setStatus(7); dto.setListeningTest(false); expect(dto, "Reading", "Reading typed");
    }
    @Test public void folderMoveIsPersistedWithoutReplacingQuestionsOrAnswers() {
        QuestionType kind = manager.find(QuestionType.class, 11L);
        if (kind == null) {
            manager.createNativeQuery("insert into tbl_question_type (id, name, create_date, created_by) values (11, 'Published tests', CURRENT_TIMESTAMP, 'test')").executeUpdate();
            kind = manager.find(QuestionType.class, 11L);
        }
        Question root = question("Move me", 7, "COMPREHENSIVE"); root.setQuestionType(kind); root.setUser(owner);
        root.setQuestion("Original text"); root.setVideoUrl("https://youtu.be/M7lc1UVf-VE");
        Question child = question("Existing question", 7, null); child.setParent(root); child.setQuestion("Original question");
        Answer answer = new Answer(); answer.setAnswer("Original answer"); manager.persist(answer);
        QuestionAnswer link = new QuestionAnswer(); link.setQuestion(child); link.setAnswer(answer); link.setCorrect(true); manager.persist(link);
        TestFolder folder = new TestFolder(); folder.setName("Practice"); folder.setOwner(owner); manager.persist(folder); manager.flush();
        QuestionRepository questions = mock(QuestionRepository.class);
        when(questions.findOne(root.getId())).thenAnswer(call -> manager.find(Question.class, root.getId()));
        when(questions.save(org.mockito.Matchers.any(Question.class))).thenAnswer(call -> manager.merge(call.getArguments()[0]));
        com.globits.richy.repository.TestFolderRepository folders = mock(com.globits.richy.repository.TestFolderRepository.class);
        when(folders.findOne(folder.getId())).thenAnswer(call -> manager.find(TestFolder.class, folder.getId()));
        com.globits.richy.service.impl.TestFolderServiceImpl moves = new com.globits.richy.service.impl.TestFolderServiceImpl();
        ReflectionTestUtils.setField(moves, "questionRepository", questions); ReflectionTestUtils.setField(moves, "repository", folders);
        org.springframework.security.core.context.SecurityContextHolder.getContext().setAuthentication(
            new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(owner, "unused",
                Collections.singletonList(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_USER"))));
        try {
            moves.moveTest(root.getId(), folder.getId()); manager.flush(); manager.clear();
            Question saved = manager.find(Question.class, root.getId());
            assertEquals(folder.getId(), saved.getTestFolder().getId()); assertEquals("Original text", saved.getQuestion());
            assertEquals(7, saved.getStatus()); assertEquals(owner.getId(), saved.getUser().getId());
            assertEquals("https://youtu.be/M7lc1UVf-VE", saved.getVideoUrl());
            assertEquals("Original question", manager.find(Question.class, child.getId()).getQuestion());
            assertEquals("Original answer", manager.find(QuestionAnswer.class, link.getId()).getAnswer().getAnswer());
            moves.moveTest(root.getId(), null); manager.flush(); manager.clear();
            assertNull(manager.find(Question.class, root.getId()).getTestFolder());
        } finally { org.springframework.security.core.context.SecurityContextHolder.clearContext(); }
    }
    @Test public void unassignedSearchKeepsDraftAndHiddenVisibilityRules() {
        QuestionDto dto = filter(9); dto.setWithoutTopics(true); expect(dto, "Draft", "Standalone");
        dto.setStatus(7); expect(dto, "Standalone"); dto.setStatus(8); expect(dto, "Hidden");
    }
    @Test public void unassignedSearchIgnoresStaleTopicSelectionsAndStillSearchesTheTitle() {
        QuestionDto dto = filter(9); dto.setWithoutTopics(true); dto.setTopicOwnerUserId(owner.getId());
        dto.setTopicCategoryId(category.getId()); dto.setTopicId(topic.getId());
        QuestionTopicDto selected = new QuestionTopicDto(); TopicDto selectedTopic = new TopicDto(); selectedTopic.setId(topic.getId()); selected.setTopic(selectedTopic);
        dto.setQuestionTopics(Collections.singletonList(selected)); dto.setTextSearch("Stand"); dto.setFindExactWord(false);
        expect(dto, "Standalone");
    }
    @Test public void explicitTopicFiltersStillWorkAndDoNotDuplicateTests() {
        QuestionDto dto = filter(7); dto.setTopicOwnerUserId(owner.getId()); dto.setTopicCategoryId(category.getId()); expect(dto, "Tagged");
        dto.setTopicId(topic.getId()); expect(dto, "Tagged");
    }
    @Test public void pageCountsAreConsistentForUnassignedAndAllTests() {
        QuestionDto dto = filter(9); dto.setWithoutTopics(true);
        Page<QuestionForTestsDto> first = service.getPageObjectForTests(dto, 1, 1), second = service.getPageObjectForTests(dto, 2, 1);
        assertEquals(2L, first.getTotalElements()); assertEquals(2L, second.getTotalElements());
        assertNotEquals(first.getContent().get(0).getId(), second.getContent().get(0).getId());
        dto.setWithoutTopics(false); dto.setStatus(7);
        first = service.getPageObjectForTests(dto, 1, 1); second = service.getPageObjectForTests(dto, 2, 1);
        assertEquals(2L, first.getTotalElements()); assertEquals(2L, second.getTotalElements());
        assertNotEquals(first.getContent().get(0).getId(), second.getContent().get(0).getId());
    }

    @Test public void readingLibrarySortsNumberedTitlesBeforePagingAndOnlyLoadsCardFields() {
        TestFolder folder = new TestFolder();
        folder.setName("VOL 1"); folder.setTestMode("READING"); folder.setOwner(owner);
        manager.persist(folder);
        Question ten = question("Library Test 10", 7, "READING");
        Question two = question("Library Test 2", 7, "READING");
        ten.setTestFolder(folder); two.setTestFolder(folder);
        ten.setPronounce("unused.mp3");
        two.setDescription("Passage text that belongs to the opened test.");
        link(ten, topic);
        question("Library Test 1", 6, "READING").setTestFolder(folder);
        question("Library Test 3", 7, "LISTENING").setTestFolder(folder);
        manager.flush();
        manager.clear();
        com.globits.richy.service.impl.TestFolderServiceImpl folderService = mock(com.globits.richy.service.impl.TestFolderServiceImpl.class);
        when(folderService.descendantIds(folder.getId(), true)).thenReturn(Collections.singletonList(folder.getId()));
        ReflectionTestUtils.setField(service, "testFolderService", folderService);

        QuestionDto dto = filter(7);
        dto.setTestFormat(null); dto.setListeningTest(false); dto.setReadingLibrary(true);
        dto.setTestFolderId(folder.getId()); dto.setTextSearch("Library Test"); dto.setFindExactWord(false);
        dto.setTestSort("NAME_ASC");
        org.hibernate.stat.Statistics statistics = factory.getStatistics();
        statistics.setStatisticsEnabled(true);
        statistics.clear();
        try {
            Page<QuestionForTestsDto> first = service.getPageObjectForTests(dto, 1, 1);
            Page<QuestionForTestsDto> second = service.getPageObjectForTests(dto, 2, 1);
            assertEquals(2L, first.getTotalElements());
            assertEquals(two.getId(), first.getContent().get(0).getId());
            QuestionForTestsDto card = second.getContent().get(0);
            assertEquals(ten.getId(), card.getId());
            assertEquals("VOL 1", card.getTestFolder().getName());
            assertEquals(owner.getUsername(), card.getTestFolder().getOwnerName());
            assertEquals(1, card.getTopics().size());
            assertEquals("Animals", card.getTopics().get(0).getName());
            assertNull(card.getTopics().get(0).getTopicCategory());
            assertNull(card.getPronounce());
            dto.setTestSort("NAME_DESC");
            assertEquals(ten.getId(), service.getPageObjectForTests(dto, 1, 1).getContent().get(0).getId());
            assertTrue(service.getPageObjectForTests(dto, 3, 1).getContent().isEmpty());
            assertEquals(0L, statistics.getEntityLoadCount());
        } finally {
            statistics.setStatisticsEnabled(false);
        }
    }

    @Test public void readingLibrarySortsByModificationDateWithCreationAsFallback() {
        Question edited = question("Library Order 1", 7, "READING");
        Question untouched = question("Library Order 2", 7, "READING");
        manager.flush();
        org.joda.time.LocalDateTime january = new org.joda.time.LocalDateTime(2026, 1, 1, 0, 0);
        manager.createQuery("update Question set createDate = :created, modifyDate = :modified where id = :id")
                .setParameter("created", january).setParameter("modified", january.plusMonths(2))
                .setParameter("id", edited.getId()).executeUpdate();
        manager.createQuery("update Question set createDate = :created, modifyDate = null where id = :id")
                .setParameter("created", january.plusMonths(1)).setParameter("id", untouched.getId()).executeUpdate();
        manager.clear();

        QuestionDto dto = filter(7);
        dto.setTestFormat(null); dto.setListeningTest(false); dto.setReadingLibrary(true);
        dto.setTextSearch("Library Order"); dto.setFindExactWord(false);
        dto.setTestSort("MODIFIED_DESC");
        assertEquals(edited.getId(), service.getPageObjectForTests(dto, 1, 1).getContent().get(0).getId());
        assertEquals(untouched.getId(), service.getPageObjectForTests(dto, 2, 1).getContent().get(0).getId());
        dto.setTestSort("MODIFIED_ASC");
        assertEquals(untouched.getId(), service.getPageObjectForTests(dto, 1, 1).getContent().get(0).getId());
        dto.setTestSort("CREATED_DESC");
        assertEquals(untouched.getId(), service.getPageObjectForTests(dto, 1, 1).getContent().get(0).getId());
        assertEquals(edited.getId(), service.getPageObjectForTests(dto, 2, 1).getContent().get(0).getId());
        dto.setTestSort("CREATED_ASC");
        assertEquals(edited.getId(), service.getPageObjectForTests(dto, 1, 1).getContent().get(0).getId());
    }
}
