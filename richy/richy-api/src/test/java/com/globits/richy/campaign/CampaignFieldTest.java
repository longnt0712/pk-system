package com.globits.richy.campaign;

import java.sql.*;
import java.time.*;
import java.util.*;
import javax.persistence.EntityManager;
import javax.persistence.EntityManagerFactory;
import javax.persistence.Query;
import org.hibernate.Session;
import org.hibernate.SessionFactory;
import org.junit.*;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;
import org.springframework.context.annotation.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.*;
import org.springframework.security.config.annotation.method.configuration.EnableGlobalMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.globits.richy.domain.*;
import com.globits.richy.dto.*;
import com.globits.richy.repository.*;
import com.globits.richy.rest.*;
import com.globits.richy.service.impl.*;
import com.globits.security.domain.Role;

/** In-memory fixtures only. No application bootstrap, datasource or production credentials. */
public class CampaignFieldTest {
    private AnnotationConfigApplicationContext context;
    private CampaignFieldService service;
    private CampaignRepository campaigns;
    private CampaignFlowerEntryRepository entries;
    private Connection db;
    private SessionFactory nativeFactory;
    private Session nativeSession;
    private Campaign campaign;
    private final List<CampaignFlowerEntry> colors=new ArrayList<>();
    private final List<String> sqlQueries=new ArrayList<>();
    private final String key="00000000-0000-4000-8000-000000000001";
    @Configuration @EnableGlobalMethodSecurity(securedEnabled=true,proxyTargetClass=true)
    static class Config {
        @Bean public CampaignFieldService service(){return new CampaignFieldService();}
        @Bean public CampaignFieldRepository field(){return new CampaignFieldRepository();}
        @Bean public EntityManagerFactory entityManagerFactory(){
            EntityManagerFactory factory=mock(EntityManagerFactory.class);
            when(factory.getProperties()).thenReturn(Collections.emptyMap());
            EntityManager manager=mock(EntityManager.class);
            when(factory.createEntityManager()).thenReturn(manager);return factory;
        }
        @Bean public CampaignRepository campaigns(){return mock(CampaignRepository.class);}
        @Bean public CampaignFlowerEntryRepository entries(){return mock(CampaignFlowerEntryRepository.class);}
        @Bean public RestCampaignFieldController controller(){return new RestCampaignFieldController();}
    }
    @Before public void setup() throws Exception {
        Class.forName("org.h2.Driver");
        String databaseUrl="jdbc:h2:mem:field"+UUID.randomUUID()+";MODE=MSSQLServer";
        db=DriverManager.getConnection(databaseUrl,"sa","");
        // Exercise Hibernate's native result discovery, including duplicate alias validation.
        Properties properties=new Properties();
        properties.setProperty("hibernate.connection.driver_class","org.h2.Driver");
        properties.setProperty("hibernate.connection.url",databaseUrl);
        properties.setProperty("hibernate.connection.username","sa");
        properties.setProperty("hibernate.connection.password","");
        properties.setProperty("hibernate.dialect","org.hibernate.dialect.H2Dialect");
        nativeFactory=new org.hibernate.cfg.Configuration().setProperties(properties).buildSessionFactory();
        nativeSession=nativeFactory.openSession();
        execute("create table tbl_user(id bigint primary key,active int,account_non_locked int,account_non_expired int)");
        execute("create table tbl_person(user_id bigint,patron varchar(100),last_name varchar(100),first_name varchar(100),display_name varchar(100),class_id bigint)");
        // Use the application's actual column mapping, not the Java property name.
        String roleNameColumn=Role.class.getDeclaredField("name").getAnnotation(javax.persistence.Column.class).name();
        execute("create table tbl_role(id bigint,"+roleNameColumn+" varchar(150))");
        execute("create table tbl_user_role(user_id bigint,role_id bigint)");
        execute("create table tbl_enrolment_class(id bigint,name varchar(100),school_id int,parent_id bigint,code varchar(100))");
        execute("create table tbl_user_enrolment_class(user_id bigint,enrolment_class_id bigint)");
        execute("create table tbl_campaign_flower_entry(campaign_id bigint,student_id bigint,entry_date varchar(10),item_key varchar(36),completed int,prayer_text nvarchar(120))");
        execute("insert into tbl_role values(1,'ROLE_STUDENT'),(2,'ROLE_ADMIN'),(3,'ROLE_EDUCATION_MANAGEMENT'),(4,'ROLE_STUDENT_MANAGEMENT'),(5,'ROLE_VIEWER'),(6,'ROLE_STAFF')");
        execute("insert into tbl_enrolment_class(id,name,school_id) values(12,'Thiếu 1',2),(13,'Ấu 1',2),(99,'IELTS',1)");
        participant(1,1,12,1);participant(2,1,13,1);participant(3,2,12,1);participant(4,3,12,1);participant(5,4,12,1);
        participant(6,1,99,1);participant(7,5,99,1);participant(8,1,12,0);participant(9,6,12,1);participant(10,1,null,1);
        participant(11,1,12,1);execute("insert into tbl_user_role values(11,2)");
        execute("insert into tbl_user_enrolment_class values(1,12),(1,13)");
        check(1,"2026-10-01",key,true);check(1,"2026-10-02",key,true);check(2,"2026-10-01",key,true);
        check(3,"2026-10-01",key,true);check(6,"2026-10-01",key,true);
        check(2,"2026-10-01","retired",true);check(2,"2026-10-03",key,true);
        context=new AnnotationConfigApplicationContext(Config.class);
        service=context.getBean(CampaignFieldService.class); campaigns=context.getBean(CampaignRepository.class);entries=context.getBean(CampaignFlowerEntryRepository.class);
        ReflectionTestUtils.setField(service,"clock",Clock.fixed(Instant.parse("2026-10-02T05:00:00Z"),ZoneId.of("Asia/Ho_Chi_Minh")));
        EntityManager em=mock(EntityManager.class);
        ReflectionTestUtils.setField(context.getBean(CampaignFieldRepository.class),"entityManager",em);
        when(em.createNativeQuery(anyString())).thenAnswer(call->nativeQuery((String)call.getArguments()[0]));
        campaign=new Campaign();campaign.setId(5L);campaign.setName("Cùng Mẹ, em yêu mến Chúa");campaign.setStartDate("2026-10-01");campaign.setEndDate("2026-10-31");
        SpiritualFlowerItem item=new SpiritualFlowerItem();item.setItemKey(key);item.setName("Lần hạt");campaign.getFlowerItems().add(item);
        when(campaigns.findOne(5L)).thenReturn(campaign);
        when(entries.findByCampaignIdAndStudentIdInAndDateBetween(anyLong(),anyList(),anyString(),anyString())).thenAnswer(call->{
            List<Long> ids=(List<Long>)call.getArguments()[1];String start=(String)call.getArguments()[2],end=(String)call.getArguments()[3];List<CampaignFlowerEntry> result=new ArrayList<>();
            for(CampaignFlowerEntry value:colors){if(ids.contains(value.getStudentId()) && value.getDate().compareTo(start)>=0 && value.getDate().compareTo(end)<=0){result.add(value);}}return result;
        });
        SecurityContextHolder.clearContext();
    }
    @After public void cleanup() throws Exception {SecurityContextHolder.clearContext();if(context!=null){context.close();}if(nativeSession!=null){nativeSession.close();}if(nativeFactory!=null){nativeFactory.close();}if(db!=null){db.close();}colors.clear();sqlQueries.clear();}
    private void execute(String sql) throws Exception {try(Statement s=db.createStatement()){s.execute(sql);}}
    private void participant(int id,int role,Integer classId,int active) throws Exception {
        execute("insert into tbl_user values("+id+","+active+",1,1)");
        execute("insert into tbl_person values("+id+",'Đa Minh','Nguyễn','Em "+id+"','',"+classId+")");
        execute("insert into tbl_user_role values("+id+","+role+")");
    }
    private void check(int id,String date,String item,boolean completed) throws Exception {
        execute("insert into tbl_campaign_flower_entry (campaign_id,student_id,entry_date,item_key,completed) values(5,"+id+",'"+date+"','"+item+"',"+(completed?1:0)+")");
        CampaignFlowerEntry entry=new CampaignFlowerEntry();entry.setStudentId((long)id);entry.setCampaignId(5L);entry.setDate(date);entry.setItemKey(item);entry.setCompleted(completed);colors.add(entry);
    }
    private Query nativeQuery(String sql) {
        sqlQueries.add(sql);
        // H2 has no SQL Server collation syntax. All binding and result discovery use real Hibernate.
        return nativeSession.createNativeQuery(sql.replace(" collate Latin1_General_CI_AI",""));
    }
    private void login(String role){SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("reviewer","",Collections.singletonList(new SimpleGrantedAuthority(role))));}
    private List<Long> ids(CampaignFieldDto dto){List<Long> result=new ArrayList<>();for(CampaignFieldDto.Garden g:dto.gardens){result.add(g.id);}return result;}
    @Test public void publicListIsStudentOnlyIncludesZeroAndExcludesOtherSchoolAndMixedManagerRoles(){
        CampaignFieldDto dto=service.students(5L,null,"","",6);assertEquals(Arrays.asList(1L,2L,10L),ids(dto));assertEquals(2,dto.gardens.get(0).completedCount);assertEquals(1,dto.gardens.get(1).completedCount);assertEquals(0,dto.gardens.get(2).completedCount);
        assertEquals(Arrays.asList("Thiếu 1","Ấu 1"),dto.gardens.get(0).classes);assertEquals("Đa Minh",dto.gardens.get(0).saintName);assertEquals("Nguyễn Em 1",dto.gardens.get(0).fullName);
        login("ROLE_ADMIN");assertEquals(Arrays.asList(1L,2L,10L),ids(service.students(5L,null,"","",6)));
    }
    @Test public void privateListRequiresAdminOrEitherManager(){
        for(String role:Arrays.asList("ROLE_STUDENT","ROLE_STAFF")){login(role);try{service.managed(5L,null,"","",6);fail();}catch(AccessDeniedException expected){}}
        SecurityContextHolder.clearContext();try{service.managed(5L,null,"","",6);fail();}catch(org.springframework.security.core.AuthenticationException expected){}catch(AccessDeniedException expected){}
        for(String role:Arrays.asList("ROLE_ADMIN","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT")){login(role);assertTrue(ids(service.managed(5L,null,"","",12)).containsAll(Arrays.asList(3L,4L,5L,11L)));}
    }
    @Test public void classFilterSupportsMultipleClassesAndRejectsForeignClasses(){
        assertEquals(Arrays.asList(1L,2L),ids(service.students(5L,13L,"","",6)));
        try{service.students(5L,99L,"","",6);fail();}catch(CampaignService.InvalidCampaignException expected){}
    }
    @Test public void publicClassOptionsIncludeSafeHierarchyWithoutChangingClassMembershipFilters() throws Exception {
        execute("insert into tbl_enrolment_class values(14,'Đội Lucia',2,12,'LC'),(15,'Đội khác trường cha',2,99,'OTHER'),(16,'Đội lẻ',2,999,'ORPHAN')");
        List<CampaignFieldDto.ClassOption> options=service.classes(5L);
        assertEquals(5,options.size());
        Map<Long,CampaignFieldDto.ClassOption> byId=new HashMap<>();
        for(CampaignFieldDto.ClassOption option:options){byId.put(option.id,option);assertEquals(Integer.valueOf(2),option.schoolId);}
        assertFalse(byId.containsKey(99L));
        assertNull(byId.get(12L).parentId);
        assertEquals("Thiếu 1",byId.get(12L).name);
        assertEquals(Long.valueOf(12L),byId.get(14L).parentId);
        assertEquals("LC",byId.get(14L).code);
        assertNull(byId.get(15L).parentId);
        assertNull(byId.get(16L).parentId);
        execute("insert into tbl_user_enrolment_class values(2,14)");
        assertEquals(Arrays.asList(2L),ids(service.students(5L,14L,"","",6)));
        login("ROLE_ADMIN");
        assertEquals(Arrays.asList(2L),ids(service.managed(5L,14L,"","",6)));
        assertEquals(Arrays.asList(1L,3L,4L,5L,11L),ids(service.managed(5L,12L,"","",12)));
    }
    @Test public void publicClassOptionsHttpPublishesOnlyClassMetadata() throws Exception {
        execute("insert into tbl_enrolment_class values(14,'Lucia',2,12,'LC')");
        MockMvc mvc=MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        MvcResult response=mvc.perform(get("/public/campaigns/5/field/classes"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store, max-age=0")).andReturn();
        com.fasterxml.jackson.databind.JsonNode options=new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.getResponse().getContentAsString());
        com.fasterxml.jackson.databind.JsonNode team=null;
        for(com.fasterxml.jackson.databind.JsonNode option:options){if(option.path("id").asLong()==14L){team=option;}}
        assertNotNull(team);assertEquals(12L,team.path("parentId").asLong());assertEquals("LC",team.path("code").asText());assertEquals(2,team.path("schoolId").asInt());
        assertEquals(5,team.size());
        String json=options.toString();assertFalse(json.contains("token"));assertFalse(json.contains("username"));assertFalse(json.contains("email"));
    }
    @Test public void cursorIsBoundedAndReachesTheZeroCreditGarden(){
        CampaignFieldDto first=service.students(5L,null,"","",1);assertEquals(Arrays.asList(1L),ids(first));assertTrue(first.hasMore);assertEquals("2:1",first.nextCursor);
        CampaignFieldDto second=service.students(5L,null,"",first.nextCursor,1);assertEquals(Arrays.asList(2L),ids(second));
        CampaignFieldDto third=service.students(5L,null,"",second.nextCursor,1);assertEquals(Arrays.asList(10L),ids(third));assertFalse(third.hasMore);
        assertTrue(sqlQueries.stream().anyMatch(sql->sql.startsWith("select top 2 ")));
    }
    @Test public void invalidFiltersAndOtherCampaignsAreRejectedBeforeQueries(){
        for(String cursor:Arrays.asList("-1:1","1:0","1:9999999999999999999","1:1 OR 1=1")){try{service.students(5L,null,"",cursor,6);fail();}catch(CampaignService.InvalidCampaignException expected){}}
        try{service.students(5L,null,"","",100);fail();}catch(CampaignService.InvalidCampaignException expected){}
        campaign.setName("Other");try{service.students(5L,null,"","",6);fail();}catch(CampaignService.InvalidCampaignException expected){}
        assertTrue(sqlQueries.isEmpty());
    }
    @Test public void searchIsBoundAndWildcardCharactersAreLiteral(){
        assertEquals(Arrays.asList(1L,10L),ids(service.students(5L,null,"Em 1","",6)));
        assertTrue(service.students(5L,null,"%' OR 1=1 --","",6).gardens.isEmpty());
        assertTrue(sqlQueries.get(sqlQueries.size()-1).contains("like :search escape"));assertFalse(sqlQueries.get(sqlQueries.size()-1).contains("OR 1=1 --"));
    }
    @Test public void publicColorReadCapsPaintToCurrentDailyCreditsAndNeverWrites() throws Exception {
        String secondKey="00000000-0000-4000-8000-000000000002";
        SpiritualFlowerItem second=new SpiritualFlowerItem();second.setItemKey(secondKey);second.setName("Thánh lễ");campaign.getFlowerItems().add(second);
        check(1,"2026-10-01",secondKey,false);colors.get(colors.size()-1).setPaintColor("#80CBC4");
        colors.get(0).setPaintColor("#F48FB1");colors.get(3).setPaintColor("#EF5350");
        CampaignFlowerEntry retired=new CampaignFlowerEntry();retired.setStudentId(1L);retired.setDate("2026-10-01");retired.setItemKey("retired");retired.setCompleted(false);retired.setPaintColor("#80CBC4");colors.add(retired);
        CampaignFieldDto dto=service.students(5L,null,"","",6);assertEquals(1,dto.gardens.get(0).colors.size());assertEquals(key,dto.gardens.get(0).colors.get(0).itemKey);
        verify(entries,never()).save(any(CampaignFlowerEntry.class));verify(entries,never()).saveAndFlush(any(CampaignFlowerEntry.class));
    }
    @Test public void publicHttpIgnoresRoleOverrideAndSerializesNoCredentialFields() throws Exception {
        login("ROLE_ADMIN");MockMvc mvc=MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        MvcResult response=mvc.perform(get("/public/campaigns/5/field").param("includeManagers","true")).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store, max-age=0")).andReturn();
        String json=response.getResponse().getContentAsString();assertFalse(json.contains("\"id\":3,"));assertFalse(json.contains("token"));assertFalse(json.contains("username"));assertFalse(json.contains("email"));
        mvc.perform(post("/public/campaigns/5/field")).andExpect(status().isMethodNotAllowed());
    }
    @Test public void adventGalleryPublishesEarnedColorsAndNeverPublishesPrayers() throws Exception {
        campaign.setName("Hoa Thiêng Mùa Vọng – Giáng Sinh 2026");
        campaign.setStartDate("2026-11-29");
        campaign.setEndDate("2027-01-03");
        campaign.getFlowerItems().get(0).setName("Tham dự Thánh lễ");
        ReflectionTestUtils.setField(service, "clock", Clock.fixed(Instant.parse("2027-01-03T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        check(1, "2026-11-30", key, true);
        colors.get(colors.size() - 1).setPaintColor("#F48FB1");
        check(1, "2026-11-30", "advent-mass-bonus", false);
        colors.get(colors.size() - 1).setPaintColor("#EF5350");
        check(1, "2026-12-01", "advent-weekly-prayer", true);
        CampaignFlowerEntry prayer = colors.get(colors.size() - 1);
        prayer.setPaintColor("#81D4FA");
        prayer.setPrayerText("Lời nguyện riêng của em");
        check(1, "2026-12-06", "advent-weekly-prayer", true);
        colors.get(colors.size() - 1).setPaintColor("#FFE082");
        check(2, "2027-01-03", key, true);

        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        MvcResult response = mvc.perform(get("/public/campaigns/5/field"))
                .andExpect(status().isOk()).andReturn();
        String json = response.getResponse().getContentAsString();
        com.fasterxml.jackson.databind.JsonNode gardens = new com.fasterxml.jackson.databind.ObjectMapper().readTree(json).path("gardens");
        com.fasterxml.jackson.databind.JsonNode garden = gardens.get(0);
        assertEquals(1L, garden.path("id").asLong());
        assertEquals(1L, garden.path("completedCount").asLong());
        assertEquals(0L, gardens.get(1).path("completedCount").asLong());
        com.fasterxml.jackson.databind.JsonNode published = garden.path("colors");
        assertEquals(3, published.size());
        assertEquals("advent-mass-bonus", published.get(1).path("itemKey").asText());
        assertEquals("advent-weekly-prayer", published.get(2).path("itemKey").asText());
        assertEquals("2026-11-29", published.get(2).path("date").asText());
        assertEquals("#81D4FA", published.get(2).path("paintColor").asText());
        assertFalse(json.contains("prayerText"));
        verify(entries, never()).save(any(CampaignFlowerEntry.class));
    }
    @Test public void weeklySheetRequiresManagementAndRestrictsParticipantScope() throws Exception {
        String path = "/api/campaigns/5/field/participants/1/sheet";
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        for (String role : Arrays.asList("ROLE_STUDENT", "ROLE_STAFF")) {
            login(role);
            try { service.participantSheet(5L, 1L, null); fail("Expected management role"); }
            catch (AccessDeniedException expected) { }
        }
        SecurityContextHolder.clearContext();
        try { service.participantSheet(5L, 1L, null); fail("Expected authenticated viewer"); }
        catch (org.springframework.security.core.AuthenticationException expected) { }
        verify(entries, never()).findByCampaignIdAndStudentIdAndDateBetween(anyLong(), anyLong(), anyString(), anyString());

        for (String role : Arrays.asList("ROLE_ADMIN", "ROLE_EDUCATION_MANAGEMENT", "ROLE_STUDENT_MANAGEMENT")) {
            login(role);
            mvc.perform(get(path)).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"));
        }
        for (long participantId : Arrays.asList(6L, 8L, 9L, 999L)) {
            mvc.perform(get("/api/campaigns/5/field/participants/" + participantId + "/sheet")).andExpect(status().isNotFound());
        }
        mvc.perform(get(path).param("week", "5")).andExpect(status().isBadRequest());
        mvc.perform(post(path)).andExpect(status().isMethodNotAllowed());
        mvc.perform(get(path.replace("/api/", "/public/"))).andExpect(status().isNotFound());
        assertEquals(Arrays.asList("2026-10-29", "2026-10-30", "2026-10-31"), service.participantSheet(5L, 1L, 4).dates);
    }

    @Test public void adventSheetLoadsCurrentWeekAndPublishesOnlyPracticeChecksAndPrayerStatus() throws Exception {
        campaign.setName("Hoa Thiêng Mùa Vọng – Giáng Sinh 2026");
        campaign.setStartDate("2026-11-29");
        campaign.setEndDate("2027-01-03");
        ReflectionTestUtils.setField(service, "clock", Clock.fixed(Instant.parse("2026-12-07T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        check(1, "2026-12-07", key, true);
        check(1, "2026-12-08", key, false);
        check(1, "2026-12-07", "retired", true);
        check(1, "2026-12-07", "advent-weekly-prayer", true);
        List<CampaignFlowerEntry> week = colors.subList(colors.size() - 4, colors.size());
        week.get(3).setPrayerText("Lời nguyện riêng của em");
        when(entries.findByCampaignIdAndStudentIdAndDateBetween(5L, 1L, "2026-12-06", "2026-12-12")).thenReturn(week);
        login("ROLE_STUDENT_MANAGEMENT");
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        String json = mvc.perform(get("/api/campaigns/5/field/participants/1/sheet")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        com.fasterxml.jackson.databind.JsonNode sheet = new com.fasterxml.jackson.databind.ObjectMapper().readTree(json);
        assertEquals(1, sheet.path("week").asInt());
        assertEquals(5, sheet.path("weekCount").asInt());
        assertEquals("2026-12-06", sheet.path("dates").get(0).asText());
        assertEquals(1, sheet.path("checks").size());
        assertEquals(key, sheet.path("checks").get(0).path("itemKey").asText());
        assertTrue(sheet.path("prayerWritten").asBoolean());
        assertFalse(json.contains("prayerText"));
        assertFalse(json.contains("token"));
        assertFalse(json.contains("studentCode"));
        CampaignFieldDto.Sheet lastWeek = service.participantSheet(5L, 1L, 4);
        assertEquals("2027-01-02", lastWeek.dates.get(6));
        assertEquals(Boolean.FALSE, lastWeek.prayerWritten);
    }

    @Test public void weeklyGalleryCountsMatchingNonemptySheetsAcrossPages() throws Exception {
        campaign.setName("Hoa Thiêng Mùa Vọng – Giáng Sinh 2026");
        campaign.setStartDate("2026-11-29");
        campaign.setEndDate("2027-01-03");
        check(1, "2026-11-30", key, true);
        check(1, "2026-12-01", key, true);
        check(2, "2026-12-01", "advent-weekly-prayer", true);
        colors.get(colors.size() - 1).setPrayerText("Lời nguyện của em");
        execute("update tbl_campaign_flower_entry set prayer_text='Lời nguyện của em' where student_id=2 and entry_date='2026-12-01'");
        check(3, "2026-11-29", "advent-weekly-prayer", false);
        check(3, "2026-12-01", "advent-weekly-prayer", true);
        execute("update tbl_campaign_flower_entry set prayer_text='' where student_id=3 and entry_date='2026-11-29'");
        execute("update tbl_campaign_flower_entry set prayer_text='Lời nguyện cũ' where student_id=3 and entry_date='2026-12-01'");
        check(4, "2026-11-30", "retired", true);
        check(5, "2026-11-30", key, false);
        check(6, "2026-11-30", key, true);
        check(10, "2026-12-06", key, true);
        check(4, "2027-01-03", key, true);

        login("ROLE_STUDENT");
        try { service.weeklySheets(5L, 0, null, "", null, 1); fail("Expected management role"); }
        catch (AccessDeniedException expected) { }
        try { service.weeklyStatistics(5L); fail("Expected management role for statistics"); }
        catch (AccessDeniedException expected) { }
        try { service.weeklyClassParticipants(5L, 0); fail("Expected management role for class lists"); }
        catch (AccessDeniedException expected) { }
        login("ROLE_STUDENT_MANAGEMENT");
        CampaignFieldDto.SheetPage first = service.weeklySheets(5L, 0, null, "", null, 1);
        assertEquals(Long.valueOf(2), first.total);
        assertEquals(Long.valueOf(1), first.nextAfterId);
        assertEquals(2, first.sheets.get(0).checks.size());
        assertEquals("Thiếu 1", first.sheets.get(0).primaryClassName);
        CampaignFieldDto.SheetPage second = service.weeklySheets(5L, 0, null, "", first.nextAfterId, 1);
        assertNull(second.nextAfterId);
        assertEquals(Long.valueOf(2), second.sheets.get(0).id);
        assertTrue(second.sheets.get(0).prayerWritten);
        assertEquals("Lời nguyện của em", second.sheets.get(0).prayerText);
        assertTrue(second.sheets.get(0).checks.isEmpty());
        assertEquals(Long.valueOf(1), service.weeklySheets(5L, 0, Collections.singletonList(12L), "", null, 6).total);
        CampaignFieldDto.SheetPage secondaryClass = service.weeklySheets(5L, 0, Collections.singletonList(13L), "Em 1", null, 6);
        assertEquals(Long.valueOf(1), secondaryClass.total);
        assertEquals("Thiếu 1", secondaryClass.sheets.get(0).primaryClassName);
        assertTrue(secondaryClass.sheets.get(0).classes.contains("Ấu 1"));
        assertEquals(Long.valueOf(2), service.weeklySheets(5L, 0, Arrays.asList(12L, 13L, 13L), "", null, 6).total);
        CampaignFieldDto.WeeklySheet unassigned = service.weeklySheets(5L, 1, null, "", null, 6).sheets.get(0);
        assertEquals(Long.valueOf(10), unassigned.id);
        assertNull(unassigned.primaryClassName);
        assertEquals(Long.valueOf(0), service.weeklySheets(5L, 4, null, "", null, 6).total);

        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        MvcResult result = mvc.perform(get("/api/campaigns/5/field/sheets").param("week", "0").param("classIds", "12", "13")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store, max-age=0")).andReturn();
        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        com.fasterxml.jackson.databind.JsonNode json = mapper.readTree(result.getResponse().getContentAsByteArray());
        assertEquals("Lời nguyện của em", json.path("sheets").get(1).path("prayerText").asText());
        assertTrue(json.path("sheets").get(0).path("prayerText").isNull());
        assertEquals("Thiếu 1", json.path("sheets").get(0).path("primaryClassName").asText());
        MvcResult singleClass = mvc.perform(get("/api/campaigns/5/field/sheets").param("week", "0").param("classId", "12"))
                .andExpect(status().isOk()).andReturn();
        assertEquals(1, mapper.readTree(singleClass.getResponse().getContentAsByteArray()).path("total").asInt());
        mvc.perform(get("/public/campaigns/5/field/sheets")).andExpect(status().isNotFound());
        execute("insert into tbl_enrolment_class(id,name,school_id) values(14,'Lớp mới',2)");
        MvcResult stats = mvc.perform(get("/api/campaigns/5/field/sheets/statistics")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store, max-age=0")).andReturn();
        com.fasterxml.jackson.databind.JsonNode statistics = mapper.readTree(stats.getResponse().getContentAsByteArray());
        assertEquals(5, statistics.path("weeks").size());
        assertEquals("2027-01-02", statistics.path("weeks").get(4).path("dates").get(6).asText());
        Map<Integer, String> counts = new HashMap<>();
        for (com.fasterxml.jackson.databind.JsonNode row : statistics.path("classes")) {
            counts.put(row.path("id").asInt(), row.path("counts").toString());
        }
        assertEquals("[1,0,0,0,0]", counts.get(12));
        assertEquals("[2,0,0,0,0]", counts.get(13));
        assertEquals("[0,0,0,0,0]", counts.get(14));
        assertEquals("[0,1,0,0,0]", counts.get(0));
        assertEquals(4, counts.size());
        assertFalse(statistics.toString().contains("prayerText"));
        assertFalse(statistics.toString().contains("fullName"));
        mvc.perform(get("/public/campaigns/5/field/sheets/statistics")).andExpect(status().isNotFound());
        execute("insert into tbl_person values(1,'Đa Minh','Nguyễn','Em Z','',12)");
        MvcResult participants = mvc.perform(get("/api/campaigns/5/field/sheets/statistics/participants").param("week", "0"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0")).andReturn();
        com.fasterxml.jackson.databind.JsonNode classLists = mapper.readTree(participants.getResponse().getContentAsByteArray());
        assertEquals(0, classLists.path("week").asInt());
        Map<Integer, List<String>> names = new HashMap<>();
        for (com.fasterxml.jackson.databind.JsonNode row : classLists.path("classes")) {
            List<String> members = new ArrayList<>();
            for (com.fasterxml.jackson.databind.JsonNode member : row.path("participants")) {
                members.add(member.path("saintName").asText() + " " + member.path("fullName").asText());
            }
            names.put(row.path("id").asInt(), members);
        }
        assertEquals(Collections.singletonList("Đa Minh Nguyễn Em 1"), names.get(12));
        assertEquals(Arrays.asList("Đa Minh Nguyễn Em 1", "Đa Minh Nguyễn Em 2"), names.get(13));
        assertTrue(names.get(14).isEmpty());
        assertFalse(names.containsKey(0));
        assertFalse(classLists.toString().contains("prayerText"));
        mvc.perform(get("/public/campaigns/5/field/sheets/statistics/participants").param("week", "0")).andExpect(status().isNotFound());
        CampaignFieldDto.WeeklyClassParticipants nextWeek = service.weeklyClassParticipants(5L, 1);
        CampaignFieldDto.ClassParticipants unassignedMembers = nextWeek.classes.get(nextWeek.classes.size() - 1);
        assertEquals(Long.valueOf(0), unassignedMembers.id);
        assertEquals(1, unassignedMembers.participants.size());
        assertEquals(Long.valueOf(10), unassignedMembers.participants.get(0).id);
        assertFalse(json.toString().contains("paintColor"));
        assertFalse(json.toString().contains("token"));
    }

    @Test public void campaignTotalsCountEachStudentOnceAndIncludeStudentsWithNoEntries() throws Exception {
        campaign.setName("Hoa Thiêng Mùa Vọng – Giáng Sinh 2026");
        campaign.setStartDate("2026-11-29");
        campaign.setEndDate("2027-01-03");
        participant(12, 1, 12, 1);
        participant(13, 1, 13, 1);
        participant(14, 1, 13, 1);
        participant(15, 1, null, 1);
        execute("insert into tbl_enrolment_class(id,name,school_id) values(14,'Lớp mới',2)");
        execute("insert into tbl_person values(2,'Đa Minh','Nguyễn','Em Z','',null)");
        check(1, "2026-11-29", key, true);
        check(1, "2027-01-02", key, true);
        check(2, "2026-11-29", key, true);
        check(3, "2026-12-06", key, true);
        check(6, "2026-12-06", key, true);
        check(10, "2026-12-06", key, true);
        check(12, "2027-01-03", key, true);
        check(13, "2026-11-29", "advent-weekly-prayer", false);
        check(13, "2026-12-01", "advent-weekly-prayer", true);
        check(13, "2026-12-06", "advent-weekly-prayer", true);
        execute("update tbl_campaign_flower_entry set prayer_text='Lời nguyện' where student_id=13 and completed=1");
        execute("update tbl_campaign_flower_entry set prayer_text='' where student_id=13 and completed=0");
        check(14, "2026-12-06", key, false);
        check(14, "2026-12-06", "retired", true);

        login("ROLE_STUDENT");
        try { service.campaignStatistics(5L); fail("Expected management role for campaign totals"); }
        catch (AccessDeniedException expected) { }
        login("ROLE_STUDENT_MANAGEMENT");
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        MvcResult response = mvc.perform(get("/api/campaigns/5/field/sheets/statistics/campaign"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0")).andReturn();
        com.fasterxml.jackson.databind.JsonNode statistics = new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(response.getResponse().getContentAsByteArray());
        assertEquals("2026-11-29", statistics.path("startDate").asText());
        assertEquals("2027-01-02", statistics.path("endDate").asText());
        assertEquals(4, statistics.path("totals").path("completed").asInt());
        assertEquals(3, statistics.path("totals").path("pending").asInt());
        Map<Integer, List<Integer>> counts = new HashMap<>();
        Map<Integer, List<String>> names = new HashMap<>();
        for (com.fasterxml.jackson.databind.JsonNode row : statistics.path("classes")) {
            int classId = row.path("id").asInt();
            counts.put(classId, Arrays.asList(row.path("completed").asInt(), row.path("pending").asInt()));
            List<String> members = new ArrayList<>();
            for (com.fasterxml.jackson.databind.JsonNode member : row.path("participants")) {
                members.add(member.path("saintName").asText() + " " + member.path("fullName").asText());
            }
            names.put(classId, members);
            assertEquals(row.path("completed").asInt(), members.size());
        }
        assertEquals(Arrays.asList(1, 1), counts.get(12));
        assertEquals(Arrays.asList(3, 1), counts.get(13));
        assertEquals(Arrays.asList(0, 0), counts.get(14));
        assertEquals(Arrays.asList(1, 1), counts.get(0));
        assertEquals(Collections.singletonList("Đa Minh Nguyễn Em 1"), names.get(12));
        assertEquals(Arrays.asList("Đa Minh Nguyễn Em 1", "Đa Minh Nguyễn Em 13", "Đa Minh Nguyễn Em 2"), names.get(13));
        assertEquals(Collections.singletonList("Đa Minh Nguyễn Em 10"), names.get(0));
        assertTrue(names.get(14).isEmpty());
        assertFalse(statistics.toString().contains("prayerText"));
        assertFalse(statistics.toString().contains("token"));
        mvc.perform(get("/public/campaigns/5/field/sheets/statistics/campaign")).andExpect(status().isNotFound());
    }

    @Test public void classExportRequiresAdminAndIncludesManagersAndZeroGardens() {
        for(String role:Arrays.asList("ROLE_STUDENT","ROLE_STAFF","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT")){
            login(role);try{service.exportGardens(5L,12L,"",12);fail("Export must require Admin");}catch(AccessDeniedException expected){}
        }
        SecurityContextHolder.clearContext();try{service.exportGardens(5L,12L,"",12);fail();}catch(org.springframework.security.core.AuthenticationException expected){}catch(AccessDeniedException expected){}
        login("ROLE_ADMIN");assertEquals(Arrays.asList(1L,3L,4L,5L,11L),ids(service.exportGardens(5L,12L,"",12)));
        assertEquals(Arrays.asList(1L,2L),ids(service.exportGardens(5L,13L,"",12)));
        assertEquals(Arrays.asList(10L),ids(service.exportGardens(5L,0L,"",12)));
        for(Long classId:Arrays.asList(null,-1L,99L)) {try{service.exportGardens(5L,classId,"",12);fail();}catch(CampaignService.InvalidCampaignException expected){}}
        try{service.exportGardens(5L,12L,"",13);fail();}catch(CampaignService.InvalidCampaignException expected){}
        verify(entries,never()).saveAndFlush(any(CampaignFlowerEntry.class));
    }
    @Test public void exportCursorRemainsStableWhenChecksChangeBetweenPages() throws Exception {
        login("ROLE_ADMIN");CampaignFieldDto first=service.exportGardens(5L,12L,"",1);assertEquals(Arrays.asList(1L),ids(first));
        // A person becoming first in the normal leaderboard must not be skipped by an export.
        check(3,"2026-10-02",key,true);check(3,"2026-10-02",key,true);check(3,"2026-10-02",key,true);
        CampaignFieldDto second=service.exportGardens(5L,12L,first.nextCursor,1);assertEquals(Arrays.asList(3L),ids(second));
        CampaignFieldDto third=service.exportGardens(5L,12L,second.nextCursor,12);assertEquals(Arrays.asList(4L,5L,11L),ids(third));assertFalse(third.hasMore);
        assertTrue(sqlQueries.stream().anyMatch(sql->sql.contains("u.id>:afterId") && sql.endsWith("order by u.id asc")));
    }
    @Test public void adminExportHttpIsBoundedAndNeverExposesCredentials() throws Exception {
        login("ROLE_ADMIN");MockMvc mvc=MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFieldController.class)).build();
        MvcResult response=mvc.perform(get("/api/campaigns/5/field/export").param("classId","12").param("size","12")).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store, max-age=0")).andReturn();
        String json=response.getResponse().getContentAsString();assertTrue(json.contains("\"id\":3,"));assertFalse(json.contains("token"));assertFalse(json.contains("username"));
        mvc.perform(get("/api/campaigns/5/field/export")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/campaigns/5/field/export").param("classId","99")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/campaigns/5/field/export").param("classId","12").param("size","100")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/campaigns/5/field/export").param("classId","12")).andExpect(status().isMethodNotAllowed());
    }
}
