package com.globits.richy.attendance;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;
import java.util.stream.Collectors;
import javax.persistence.Entity;
import javax.persistence.EntityManager;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.joda.JodaModule;
import com.globits.core.domain.Person;
import com.globits.core.dto.PersonDto;
import com.globits.richy.domain.EnrolmentClass;
import com.globits.richy.domain.PersonDate;
import com.globits.richy.dto.PersonDateDto;
import com.globits.richy.dto.PersonDateBulkCreateDto;
import com.globits.richy.dto.AttendanceConfigDto;
import com.globits.richy.repository.EnrolmentClassRepository;
import com.globits.richy.repository.PersonDateRepository;
import com.globits.richy.service.AttendanceConfigService;
import com.globits.security.repository.UserRepository;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.joda.time.DateTimeUtils;
import static org.mockito.Mockito.*;
import com.globits.richy.service.impl.PersonDateServiceImpl;
import com.globits.security.domain.User;
import com.globits.security.domain.UserGroup;
import com.globits.security.dto.UserDto;
import org.hibernate.SessionFactory;
import org.hibernate.cfg.Configuration;
import org.joda.time.LocalDateTime;
import org.joda.time.DateTime;
import org.joda.time.DateTimeZone;
import org.junit.After;
import org.junit.AfterClass;
import org.junit.Before;
import org.junit.BeforeClass;
import org.junit.Test;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.data.domain.Page;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.Assert.*;

/** Executes the actual attendance data/count HQL against an isolated in-memory database. */
public class PersonDateSecondaryClassTest {
    private static SessionFactory factory;
    private EntityManager manager;
    private PersonDateServiceImpl service;
    private EnrolmentClass primaryClass, choirClass, otherClass;
    private UserGroup choirGroup, otherGroup;
    private User multi, choirPrimary, secondaryOnly, inactive, nonmember, unassigned;

    @BeforeClass public static void createDatabase() throws Exception {
        Configuration configuration = new Configuration()
                .setProperty("hibernate.connection.driver_class", "org.h2.Driver")
                // The bundled H2 needs PageStore for the QR query's SELECT FOR UPDATE with a join.
                .setProperty("hibernate.connection.url", "jdbc:h2:mem:person_date_secondary;MODE=MSSQLServer;MV_STORE=FALSE;MVCC=FALSE")
                .setProperty("hibernate.dialect", "org.hibernate.dialect.H2Dialect")
                .setProperty("hibernate.hbm2ddl.auto", "create-drop")
                .setProperty("hibernate.show_sql", "false");
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));
        for (org.springframework.beans.factory.config.BeanDefinition definition : scanner.findCandidateComponents("com.globits")) {
            configuration.addAnnotatedClass(Class.forName(definition.getBeanClassName()));
        }
        factory = configuration.buildSessionFactory();
    }

    @AfterClass public static void closeDatabase() { if (factory != null) factory.close(); }

    @Before public void setup() {
        manager = factory.createEntityManager();
        manager.getTransaction().begin();
        service = new PersonDateServiceImpl();
        ReflectionTestUtils.setField(service, "manager", manager);
        primaryClass = enrollmentClass("Primary", 2);
        choirClass = enrollmentClass("Choir", 2);
        otherClass = enrollmentClass("Other", 2);
        choirGroup = group("Choir group");
        otherGroup = group("Other group");
        multi = user("multi", true, primaryClass, choirClass.getId(), otherClass.getId());
        multi.getGroups().add(choirGroup); multi.getGroups().add(otherGroup);
        choirPrimary = user("choir-primary", true, choirClass, choirClass.getId(), otherClass.getId());
        choirPrimary.getGroups().add(choirGroup);
        secondaryOnly = user("secondary-only", true, null, choirClass.getId());
        secondaryOnly.getGroups().add(otherGroup);
        inactive = user("inactive", false, primaryClass, choirClass.getId());
        nonmember = user("nonmember", true, otherClass);
        unassigned = user("unassigned", true, null);
        manager.flush();
    }

    @After public void rollback() {
        DateTimeUtils.setCurrentMillisSystem();
        if (manager != null) {
            if (manager.getTransaction().isActive()) manager.getTransaction().rollback();
            manager.close();
        }
    }

    private void parish() {
        choirClass.setName("CA ĐOÀN");
        manager.flush();
        JpaRepositoryFactory repositories = new JpaRepositoryFactory(manager);
        ReflectionTestUtils.setField(service, "personDateRepository", repositories.getRepository(PersonDateRepository.class));
        ReflectionTestUtils.setField(service, "enrolmentClassRepository", repositories.getRepository(EnrolmentClassRepository.class));
        AttendanceConfigService config = mock(AttendanceConfigService.class);
        when(config.getConfig()).thenReturn(new AttendanceConfigDto(null));
        ReflectionTestUtils.setField(service, "attendanceConfigService", config);
    }

    private void team() {
        parish();
        multi.getEnrollmentClassIds().remove(choirClass.getId());
        otherClass.setParent(primaryClass);
        manager.flush();
    }

    @Test public void teamFirstThenParentAndTeamCreatesOneRegisterEvenWithoutChoir() {
        team();
        choirClass.setName("Other class");
        UserRepository users = mock(UserRepository.class);
        when(users.getUsersByEnrollmentClass(otherClass.getId().intValue())).thenReturn(Arrays.asList(multi));
        when(users.getUsersByEnrollmentClassIds(anyList())).thenReturn(Arrays.asList(multi));
        ReflectionTestUtils.setField(service, "userRepository", users);
        PersonDateBulkCreateDto request = new PersonDateBulkCreateDto();
        request.setSchoolId(2);
        request.setAttendanceDate("2026-10-24");
        request.setClassIds(Arrays.asList(otherClass.getId()));
        assertEquals(1, service.saveListByEnrollmentClasses(request).get(0).getCreatedStudents());
        request.setClassIds(Arrays.asList(primaryClass.getId(), otherClass.getId()));
        service.saveListByEnrollmentClasses(request).forEach(report -> {
            assertEquals(0, report.getCreatedStudents());
            assertEquals(1, report.getExistingStudents());
        });
        List<PersonDate> rows = manager.createQuery("from PersonDate", PersonDate.class).getResultList();
        assertEquals(1, rows.size());
        assertEquals(primaryClass.getId(), rows.get(0).getAttendanceClassId());
        expect(filter(otherClass, 2), rows.get(0));
        expect(filter(primaryClass, 2), rows.get(0));
    }

    @Test public void manualTeamEntryAndUsernameLookupReuseTodaysParentRow() {
        team();
        DateTimeUtils.setCurrentMillisFixed(DateTime.parse("2026-10-24T09:15:00+07:00").getMillis());
        PersonDate main = attendance(multi, 2, primaryClass.getId());
        manager.flush();
        UserRepository users = mock(UserRepository.class);
        when(users.getOne(multi.getId())).thenReturn(multi);
        ReflectionTestUtils.setField(service, "userRepository", users);
        PersonDateDto change = filter(otherClass, 2);
        change.getUser().setId(multi.getId());
        change.setStatusClass(1);
        assertEquals(main.getId(), service.saveObject(change).getId());
        change.getUser().setUsername(multi.getUsername());
        change.setStatusClass(2);
        assertEquals(main.getId(), service.saveObject(change).getId());
        assertEquals(Integer.valueOf(2), main.getStatusClass());
        expect(filter(null, 2), main);
    }

    @Test public void parentIncludesNestedTeamsButEachTeamOnlyListsItsMembers() {
        team();
        EnrolmentClass nested = enrollmentClass("Nested", 2); nested.setParent(otherClass);
        EnrolmentClass sibling = enrollmentClass("Sibling", 2); sibling.setParent(primaryClass);
        PersonDate first = attendance(multi, 2, primaryClass.getId());
        PersonDate second = attendance(user("nested", true, nested), 2, primaryClass.getId());
        PersonDate third = attendance(user("sibling", true, sibling), 2, primaryClass.getId());
        expect(filter(primaryClass, 2), first, second, third);
        expect(filter(otherClass, 2), first, second);
        expect(filter(nested, 2), second);
        expect(filter(sibling, 2), third);
    }

    @Test public void legacyTeamMarksAreCombinedBeforePagingAndCancellationDoesNotReviveThem() {
        team();
        PersonDate child = attendance(multi, 2, otherClass.getId());
        child.setStatusClass(3); child.setTimeGoToClass(new LocalDateTime(2026, 10, 24, 9, 25));
        PersonDate main = attendance(multi, 2, primaryClass.getId());
        main.setStatusMass(1);
        PersonDate next = attendance(multi, 2, otherClass.getId());
        next.setCreateDate(main.getCreateDate().plusDays(1));
        PersonDate separate = attendance(multi, 2, enrollmentClass("Separate", 2).getId());
        PersonDate english = attendance(multi, 1, otherClass.getId());
        expect(filter(null, 2), main, next, separate);
        expect(filter(null, 1), english);
        expect(filter(otherClass, 2), main, next);
        PersonDateDto search = filter(primaryClass, 2);
        search.setTextSearch("multi");
        Page<PersonDateDto> page = service.getPageObject(search, 1, 1);
        assertEquals(2, page.getTotalElements());
        PersonDateDto first = page.getContent().get(0);
        assertEquals(main.getId(), first.getId());
        assertEquals(Integer.valueOf(1), first.getStatusMass());
        assertEquals(Integer.valueOf(3), first.getStatusClass());
        assertEquals(new PersonDateDto(child).getTimeGoToClass(), first.getTimeGoToClass());
        assertEquals(Integer.valueOf(3), service.getObjectById(main.getId()).getStatusClass());
        assertEquals(main.getId(), service.getObjectById(child.getId()).getId());
        assertEquals(next.getId(), service.getPageObject(search, 2, 1).getContent().get(0).getId());
        PersonDateDto change = filter(otherClass, 2); change.setId(child.getId()); change.setStatusClass(2);
        assertEquals(main.getId(), service.saveObject(change).getId());
        assertNull(child.getTimeGoToClass());
        assertEquals(Integer.valueOf(2), service.getPageObject(search, 1, 1).getContent().get(0).getStatusClass());
        change.setStatusClass(1); service.saveObject(change);
        assertEquals(Integer.valueOf(1), main.getStatusClass());
        assertEquals(main.getTimeGoToClass(), child.getTimeGoToClass());
        assertEquals(Integer.valueOf(2), next.getStatusClass());
        assertEquals(Integer.valueOf(2), separate.getStatusClass());
    }

    @Test public void qrRecognizesAnEarlierTeamScanAndSharesTheClassWithChoir() {
        team();
        multi.getEnrollmentClassIds().add(choirClass.getId());
        PersonDate child = attendance(multi, 2, otherClass.getId());
        child.setStatusClass(1); child.setTimeGoToClass(new LocalDateTime(2026, 10, 24, 9, 1));
        PersonDate main = attendance(multi, 2, primaryClass.getId());
        PersonDate choir = attendance(multi, 2, choirClass.getId()); choir.setStatusMass(5);
        expect(filter(null, 2), main);
        expect(filter(choirClass, 2), main);
        expect(filter(otherClass, 2), main);
        DateTimeUtils.setCurrentMillisFixed(DateTime.parse("2026-10-24T09:15:00+07:00").getMillis());
        PersonDateDto request = filter(otherClass, 2);
        request.getUser().setUsername(multi.getUsername()); request.setStatusClass(1);
        PersonDateDto result = service.saveByQr(request, "2026-10-24");
        assertTrue(result.getQrAlreadyRecorded());
        assertEquals(main.getId(), result.getId());
        assertEquals(new PersonDateDto(child).getTimeGoToClass(), result.getTimeGoToClass());
        assertEquals(Integer.valueOf(5), result.getStatusMass());
    }

    @Test public void choirAndMainFiltersReturnSameRegisterIncludingEarlierMassTime() {
        parish();
        PersonDate choir = attendance(multi, 2, choirClass.getId());
        choir.setStatusMass(5);
        choir.setTimeGoToChurch(new LocalDateTime(2026, 10, 24, 7, 41));
        PersonDate main = attendance(multi, 2, primaryClass.getId());
        main.setStatusClass(1);
        attendance(multi, 1, primaryClass.getId());
        expect(filter(null, 2), main);
        expect(filter(choirClass, 2), main);
        expect(filter(primaryClass, 2), main);
        PersonDateDto result = service.getPageObject(filter(choirClass, 2), 1, 1).getContent().get(0);
        assertTrue(result.isChoirMember());
        assertEquals(Integer.valueOf(5), result.getStatusMass());
        assertEquals(new PersonDateDto(choir).getTimeGoToChurch(), result.getTimeGoToChurch());
        assertEquals(Integer.valueOf(1), result.getStatusClass());
        PersonDate next = attendance(multi, 2, primaryClass.getId());
        next.setCreateDate(main.getCreateDate().plusDays(1));
        expect(filter(choirClass, 2), main, next);
        assertEquals(next.getId(), service.getPageObject(filter(choirClass, 2), 2, 1).getContent().get(0).getId());
    }

    @Test public void manualChoirMarkAndCancellationLeaveCatechismAndOtherDaysAlone() {
        parish();
        PersonDate choir = attendance(multi, 2, choirClass.getId());
        PersonDate main = attendance(multi, 2, primaryClass.getId());
        PersonDate next = attendance(multi, 2, primaryClass.getId());
        next.setCreateDate(main.getCreateDate().plusDays(1));
        PersonDate otherSchool = attendance(multi, 1, primaryClass.getId());
        manager.flush();
        PersonDateDto request = filter(choirClass, 2);
        request.setId(main.getId());
        request.setStatusMass(1);
        PersonDateDto saved = service.saveObject(request);
        assertEquals(primaryClass.getId(), saved.getAttendanceClassId());
        assertEquals(Integer.valueOf(5), saved.getStatusMass());
        assertEquals(main.getTimeGoToChurch(), choir.getTimeGoToChurch());
        assertEquals(Integer.valueOf(2), next.getStatusMass());
        assertEquals(Integer.valueOf(2), otherSchool.getStatusMass());
        request.setStatusMass(null);
        request.setStatusClass(1);
        service.saveObject(request);
        assertEquals(Integer.valueOf(1), main.getStatusClass());
        assertEquals(Integer.valueOf(2), choir.getStatusClass());
        request.setStatusClass(null);
        request.setStatusMass(2);
        service.saveObject(request);
        assertNull(choir.getTimeGoToChurch());
        assertNull(main.getTimeGoToChurch());
        assertEquals(Integer.valueOf(1), main.getStatusClass());
        assertEquals(Integer.valueOf(2), choir.getStatusMass());
    }

    @Test public void choirQrUsesStatusFiveAndClassQrOnlyMarksCatechism() {
        parish();
        PersonDate choir = attendance(multi, 2, choirClass.getId());
        PersonDate main = attendance(multi, 2, primaryClass.getId());
        manager.flush();
        PersonDateDto request = filter(null, 2);
        request.getUser().setUsername(multi.getUsername());
        request.setStatusMass(1);
        DateTimeUtils.setCurrentMillisFixed(DateTime.parse("2026-10-24T08:10:00+07:00").getMillis());
        PersonDateDto saved = service.saveByQr(request, "2026-10-24");
        assertEquals(main.getId(), saved.getId());
        assertEquals(Integer.valueOf(5), saved.getStatusMass());
        assertTrue(service.saveByQr(request, "2026-10-24").getQrAlreadyRecorded());
        assertEquals(Integer.valueOf(2), main.getStatusClass());
        DateTimeUtils.setCurrentMillisFixed(DateTime.parse("2026-10-24T09:00:00+07:00").getMillis());
        request.setStatusMass(null);
        request.setStatusClass(1);
        saved = service.saveByQr(request, "2026-10-24");
        assertEquals(Integer.valueOf(5), saved.getStatusMass());
        assertEquals(Integer.valueOf(1), main.getStatusClass());
        assertEquals(Integer.valueOf(2), choir.getStatusClass());
    }

    @Test public void selectingChoirFirstCreatesOneInitiallyAbsentPrimaryRegister() {
        parish();
        UserRepository users = mock(UserRepository.class);
        when(users.getUsersByEnrollmentClass(anyInt())).thenReturn(Arrays.asList(multi));
        ReflectionTestUtils.setField(service, "userRepository", users);
        PersonDateBulkCreateDto request = new PersonDateBulkCreateDto();
        request.setClassIds(Arrays.asList(choirClass.getId(), primaryClass.getId()));
        request.setSchoolId(2);
        request.setAttendanceDate("2026-10-24");
        assertEquals(1, service.saveListByEnrollmentClasses(request).get(0).getCreatedStudents());
        service.saveListByEnrollmentClasses(request);
        List<PersonDate> rows = manager.createQuery("from PersonDate", PersonDate.class).getResultList();
        assertEquals(1, rows.size());
        assertEquals(primaryClass.getId(), rows.get(0).getAttendanceClassId());
        assertEquals(Integer.valueOf(2), rows.get(0).getStatusMass());
        expect(filter(choirClass, 2), rows.get(0));
    }

    @Test public void choirQueryIncludesPrimarySecondaryAndSecondaryOnlyMembershipOnce() {
        PersonDate first = attendance(multi, 2, choirClass.getId());
        PersonDate second = attendance(choirPrimary, 2, choirClass.getId());
        PersonDate third = attendance(secondaryOnly, 2, choirClass.getId());
        attendance(inactive, 2, choirClass.getId());
        attendance(nonmember, 2, choirClass.getId());
        attendance(unassigned, 2, choirClass.getId());
        expect(filter(choirClass, 2), first, second, third);
        assertEquals(primaryClass.getId().intValue(), multi.getPerson().getEnrollmentClassId().intValue());
    }

    @Test public void attendanceClassAndSchoolRemainSeparateForTheSameStudent() {
        PersonDate choir = attendance(multi, 2, choirClass.getId());
        PersonDate primary = attendance(multi, 2, primaryClass.getId());
        PersonDate english = attendance(multi, 1, choirClass.getId());
        attendance(multi, 2, otherClass.getId());
        expect(filter(choirClass, 2), choir);
        expect(filter(primaryClass, 2), primary);
        expect(filter(choirClass, 1), english);
    }

    @Test public void groupAndKeywordFiltersStillIntersectSecondaryClassMembership() {
        PersonDate first = attendance(multi, 2, choirClass.getId());
        PersonDate second = attendance(choirPrimary, 2, choirClass.getId());
        attendance(secondaryOnly, 2, choirClass.getId());
        PersonDateDto search = filter(choirClass, 2);
        search.setGroupId(choirGroup.getId());
        expect(search, first, second);
        search.setTextSearch("MULTI");
        expect(search, first);
    }

    @Test public void legacyUnscopedRowsRetainExistingClassAndSchoolCompatibility() {
        PersonDate explicit = attendance(multi, 2, choirClass.getId());
        PersonDate unscopedClass = attendance(multi, 2, null);
        PersonDate legacyChurch = attendance(multi, null, null);
        PersonDate legacyEnglish = attendance(multi, null, null);
        legacyEnglish.setStatusMass(null); legacyEnglish.setExtraClass(null);
        expect(filter(choirClass, 2), explicit, unscopedClass, legacyChurch);
        expect(filter(choirClass, 1), legacyEnglish);
    }

    @Test public void dateBoundaryUsesTheExistingNumericVietnamMidnightSearchContract() throws Exception {
        PersonDate before = attendance(multi, 2, choirClass.getId());
        PersonDate start = attendance(multi, 2, choirClass.getId());
        PersonDate end = attendance(multi, 2, choirClass.getId());
        // Vietnam midnight is deserialized as the preceding UTC calendar day.
        before.setCreateDate(new LocalDateTime(2026, 10, 23, 23, 59));
        start.setCreateDate(new LocalDateTime(2026, 10, 24, 0, 0));
        end.setCreateDate(new LocalDateTime(2026, 10, 25, 0, 0));
        PersonDateDto search = filter(choirClass, 2);
        long midnight = new DateTime(2026, 10, 24, 0, 0, DateTimeZone.forID("Asia/Ho_Chi_Minh")).getMillis();
        ObjectMapper mapper = new ObjectMapper().registerModule(new JodaModule()).setTimeZone(TimeZone.getTimeZone("UTC"));
        PersonDateDto payload = mapper.readValue("{\"startDate\":" + midnight + ",\"endDate\":" + midnight + "}", PersonDateDto.class);
        assertEquals(new LocalDateTime(2026, 10, 23, 17, 0), payload.getStartDate());
        search.setStartDate(payload.getStartDate());
        search.setEndDate(payload.getEndDate());
        expect(search, start);
    }

    @Test public void countAndPaginatedTotalsDoNotMultiplySeveralMembershipsAndGroups() {
        PersonDate first = attendance(multi, 2, choirClass.getId());
        PersonDate second = attendance(choirPrimary, 2, choirClass.getId());
        PersonDate third = attendance(secondaryOnly, 2, choirClass.getId());
        manager.flush();
        PersonDateDto search = filter(choirClass, 2);
        expect(search, first, second, third);
        Set<Long> ids = new HashSet<Long>(Arrays.asList(first.getId(), second.getId(), third.getId()));
        for (int pageNumber = 1; pageNumber <= 3; pageNumber++) {
            Page<PersonDateDto> page = service.getPageObject(search, pageNumber, 1);
            assertEquals(3L, page.getTotalElements());
            assertEquals(1, page.getContent().size());
            // The existing query does not define ordering between separate requests.
            assertTrue(ids.contains(page.getContent().get(0).getId()));
        }
    }

    @Test public void absentClassFilterDoesNotRequireAnyEnrollmentMembership() {
        PersonDate first = attendance(unassigned, 2, null);
        PersonDate second = attendance(nonmember, 2, otherClass.getId());
        attendance(inactive, 2, null);
        expect(filter(null, 2), first, second);
    }

    private EnrolmentClass enrollmentClass(String name, int schoolId) {
        EnrolmentClass value = new EnrolmentClass(); value.setName(name); value.setSchoolId(schoolId);
        manager.persist(value); return value;
    }

    private UserGroup group(String name) {
        UserGroup value = new UserGroup(); value.setName(name); manager.persist(value); return value;
    }

    private User user(String name, boolean active, EnrolmentClass primary, Long... additional) {
        User user = new User(); user.setUsername(name); user.setEmail(name + "@example.test");
        user.setPassword("unused"); user.setActive(active); user.getEnrollmentClassIds().addAll(Arrays.asList(additional));
        Person person = new Person(); person.setLastName("Nguyễn Hoàng"); person.setFirstName(name);
        person.setEnrollmentClassId(primary == null ? null : primary.getId().intValue());
        person.setUser(user); user.setPerson(person); manager.persist(user); return user;
    }

    private PersonDate attendance(User user, Integer schoolId, Long classId) {
        PersonDate row = new PersonDate(); row.setUser(user); row.setSchoolId(schoolId);
        row.setAttendanceClassId(classId); row.setStatusMass(2); row.setStatusClass(2); row.setExtraClass(2);
        manager.persist(row);
        // The audit listener initializes createDate on insert.
        row.setCreateDate(new LocalDateTime(2026, 10, 24, 0, 0));
        return row;
    }

    private PersonDateDto filter(EnrolmentClass selectedClass, Integer schoolId) {
        PersonDateDto search = new PersonDateDto(); search.setSchoolId(schoolId);
        UserDto user = new UserDto(); PersonDto person = new PersonDto(); user.setPerson(person); search.setUser(user);
        if (selectedClass != null) {
            person.setEnrollmentClassId(selectedClass.getId().intValue());
            search.setAttendanceClassId(selectedClass.getId());
        }
        return search;
    }

    private void expect(PersonDateDto search, PersonDate... expected) {
        manager.flush();
        Page<PersonDateDto> page = service.getPageObject(search, 1, 100);
        Set<Long> expectedIds = Arrays.stream(expected).map(PersonDate::getId).collect(Collectors.toSet());
        List<Long> actualIds = page.getContent().stream().map(PersonDateDto::getId).collect(Collectors.toList());
        assertEquals(expectedIds, new HashSet<Long>(actualIds));
        assertEquals(expectedIds.size(), actualIds.size());
        assertEquals(expectedIds.size(), page.getTotalElements());
    }
}
