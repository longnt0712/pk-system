package com.globits.richy.campaign;

import java.time.*;
import java.util.*;
import javax.persistence.EntityManager;
import javax.persistence.EntityManagerFactory;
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
import com.fasterxml.jackson.databind.*;
import com.globits.core.domain.Person;
import com.globits.security.domain.User;
import com.globits.security.domain.Role;
import com.globits.security.repository.UserRepository;
import com.globits.richy.domain.*;
import com.globits.richy.dto.*;
import com.globits.richy.repository.*;
import com.globits.richy.rest.*;
import com.globits.richy.service.impl.*;

public class CampaignFlowerTest {
    private AnnotationConfigApplicationContext context;
    private CampaignFlowerService service;
    private UserRepository users;
    private CampaignFlowerAccessRepository access;
    private CampaignFlowerEntryRepository entries;
    private CampaignRepository campaigns;
    private final String tokenA = String.join("", Collections.nCopies(43, "a"));
    private final String tokenB = String.join("", Collections.nCopies(43, "b"));
    private final String key = "00000000-0000-4000-8000-000000000001";
    private User studentA, studentB;
    private Campaign campaign;
    private final Map<String, CampaignFlowerEntry> saved = new HashMap<>();
    private final String today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).toString();
    @Configuration @EnableGlobalMethodSecurity(securedEnabled = true, proxyTargetClass = true)
    static class Config {
        @Bean public CampaignFlowerService service() { return new CampaignFlowerService(); }
        @Bean public EntityManagerFactory entityManagerFactory() {
            EntityManagerFactory factory = mock(EntityManagerFactory.class);
            EntityManager manager = mock(EntityManager.class);
            when(factory.getProperties()).thenReturn(Collections.emptyMap());
            when(factory.createEntityManager()).thenReturn(manager);
            return factory;
        }
        @Bean public UserRepository users() { return mock(UserRepository.class); }
        @Bean public EnrolmentClassRepository classes() { return mock(EnrolmentClassRepository.class); }
        @Bean public CampaignRepository campaigns() { return mock(CampaignRepository.class); }
        @Bean public CampaignFlowerAccessRepository access() { return mock(CampaignFlowerAccessRepository.class); }
        @Bean public CampaignFlowerEntryRepository entries() { return mock(CampaignFlowerEntryRepository.class); }
        @Bean public RestPublicCampaignFlowerController publicController() { return new RestPublicCampaignFlowerController(); }
        @Bean public RestCampaignFlowerAccessController privateController() { return new RestCampaignFlowerAccessController(); }
    }
    @Before public void setup() {
        context = new AnnotationConfigApplicationContext(Config.class);
        service = context.getBean(CampaignFlowerService.class); users = context.getBean(UserRepository.class);
        access = context.getBean(CampaignFlowerAccessRepository.class); entries = context.getBean(CampaignFlowerEntryRepository.class);
        campaigns = context.getBean(CampaignRepository.class);
        ReflectionTestUtils.setField(service, "entityManager", mock(EntityManager.class));
        studentA = student(7L, "hs0007"); studentB = student(9L, "hs0009");
        bind(tokenA, studentA); bind(tokenB, studentB);
        EnrolmentClass clazz = new EnrolmentClass(); clazz.setName("Thiếu Nhi 1"); clazz.setSchoolId(2);
        when(context.getBean(EnrolmentClassRepository.class).findOne(12L)).thenReturn(clazz);
        campaign = new Campaign(); campaign.setId(5L); campaign.setName("Mùa hoa thiêng");
        campaign.setStartDate(LocalDate.parse(today).minusDays(2).toString()); campaign.setEndDate(LocalDate.parse(today).plusDays(10).toString());
        SpiritualFlowerItem item = new SpiritualFlowerItem(); item.setItemKey(key); item.setName("Cầu nguyện"); campaign.getFlowerItems().add(item);
        when(campaigns.findOne(5L)).thenReturn(campaign); when(campaigns.activeCampaigns(today)).thenReturn(Collections.singletonList(campaign));
        when(entries.saveAndFlush(any(CampaignFlowerEntry.class))).thenAnswer(call -> {
            CampaignFlowerEntry value = (CampaignFlowerEntry) call.getArguments()[0]; saved.put(entryKey(value.getStudentId(), value.getDate(), value.getItemKey()), value); return value;
        });
        when(entries.findByCampaignIdAndStudentIdAndDateAndItemKey(anyLong(), anyLong(), anyString(), anyString())).thenAnswer(call ->
            saved.get(entryKey((Long)call.getArguments()[1], (String)call.getArguments()[2], (String)call.getArguments()[3])));
        when(entries.findByCampaignIdAndStudentIdAndDateBetween(anyLong(), anyLong(), anyString(), anyString())).thenAnswer(call -> {
            List<CampaignFlowerEntry> result = new ArrayList<>(); Long owner = (Long)call.getArguments()[1];
            String first = (String)call.getArguments()[2], last = (String)call.getArguments()[3];
            for (CampaignFlowerEntry value : saved.values()) {
                if (owner.equals(value.getStudentId()) && value.getDate().compareTo(first) >= 0 && value.getDate().compareTo(last) <= 0) { result.add(value); }
            } return result;
        });
        when(access.saveAndFlush(any(CampaignFlowerAccess.class))).thenAnswer(call -> call.getArguments()[0]);
        SecurityContextHolder.clearContext();
    }
    @After public void cleanup() { SecurityContextHolder.clearContext(); if (context != null) { context.close(); } saved.clear(); }
    private static String entryKey(Long student, String date, String item) { return student + ":" + date + ":" + item; }
    private String addPractice() {
        String next = UUID.randomUUID().toString(); SpiritualFlowerItem item = new SpiritualFlowerItem(); item.setItemKey(next); item.setName("Tham dự Thánh lễ"); campaign.getFlowerItems().add(item); return next;
    }
    private void advent() {
        campaign.setName("Hoa Thiêng Mùa Vọng – Giáng Sinh 2026");
        campaign.setStartDate("2026-11-29"); campaign.setEndDate("2027-01-03");
        ReflectionTestUtils.setField(service, "clock", Clock.fixed(Instant.parse("2026-12-02T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
    }
    @Test public void weeklyPrayerPersistsOnceAndEditingCannotCreateAnotherCredit() {
        advent();
        CampaignFlowerDto.Entry prayer = service.savePrayer(tokenA, 5L, 0, "  Lạy Chúa Hài Đồng,   xin cho gia đình con bình an.  ");
        assertEquals("Lạy Chúa Hài Đồng, xin cho gia đình con bình an.", prayer.prayerText);
        assertEquals("2026-11-29", prayer.date); assertTrue(prayer.completed);
        assertNull(prayer.paintColor);
        assertEquals(prayer.prayerText, service.sheet(tokenA, 5L, 0).entries.get(0).prayerText);
        try { service.paint(tokenA, 5L, prayer.date, key, "#EF5350"); fail("Prayer unlocked a regular petal"); }
        catch (CampaignService.InvalidCampaignException expected) { }
        service.paint(tokenA, 5L, prayer.date, prayer.itemKey, "#EF5350");
        ReflectionTestUtils.setField(service, "clock", Clock.fixed(Instant.parse("2026-12-03T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        CampaignFlowerDto.Entry edited = service.savePrayer(tokenA, 5L, 0, "Lạy Chúa, xin giúp con biết yêu thương.");
        assertEquals(prayer.date, edited.date);
        assertEquals("#EF5350", edited.paintColor);
        assertTrue(service.sheet(tokenB, 5L, 0).entries.isEmpty());
        CampaignFlowerDto.Entry cleared = service.savePrayer(tokenA, 5L, 0, " \n\t ");
        assertFalse(cleared.completed);
        assertNull(cleared.paintColor);
        try { service.paint(tokenA, 5L, prayer.date, prayer.itemKey, "#EF5350"); fail("Cleared prayer petal was paintable"); }
        catch (CampaignService.InvalidCampaignException expected) { }
        assertEquals(0, service.garden(tokenA, 5L).entries.stream().filter(entry -> entry.paintColor != null).count());
        assertNull(service.savePrayer(tokenA, 5L, 0, prayer.prayerText).paintColor);
        assertEquals(1, saved.values().stream().filter(entry -> entry.getPrayerText() != null).count());
    }
    @Test public void adventMassEarnsTwoCreditsAndPrayerProvidesTheSixthPetal() {
        advent(); String mass = addPractice();
        String date = "2026-12-02";
        service.check(tokenA, 5L, date, key, true); service.check(tokenA, 5L, date, mass, true);
        for (String name : Arrays.asList("Hy sinh", "Làm tông đồ")) {
            SpiritualFlowerItem item = new SpiritualFlowerItem(); item.setItemKey(UUID.randomUUID().toString()); item.setName(name);
            campaign.getFlowerItems().add(item); service.check(tokenA, 5L, date, item.getItemKey(), true);
        }
        for (SpiritualFlowerItem item : campaign.getFlowerItems()) { service.paint(tokenA, 5L, date, item.getItemKey(), "#EF5350"); }
        service.paint(tokenA, 5L, date, "advent-mass-bonus", "#81D4FA");
        String sunday = "2026-11-29", prayerKey = "advent-weekly-prayer";
        try { service.paint(tokenA, 5L, sunday, prayerKey, "#EF5350"); fail("No written prayer"); }
        catch (CampaignService.InvalidCampaignException expected) { }
        service.savePrayer(tokenA, 5L, 0, "Lạy Chúa Hài Đồng, xin giúp con làm việc tốt.");
        try { service.paint(tokenA, 5L, date, prayerKey, "#EF5350"); fail("A weekday had a prayer petal"); }
        catch (CampaignService.InvalidCampaignException expected) { }
        assertEquals(6, service.paint(tokenA, 5L, sunday, prayerKey, "#FFE082").entries.stream().filter(entry -> entry.paintColor != null).count());
        service.check(tokenA, 5L, date, mass, false);
        assertEquals(4, service.garden(tokenA, 5L).entries.stream().filter(entry -> entry.paintColor != null).count());
        service.savePrayer(tokenA, 5L, 0, "");
        assertEquals(3, service.garden(tokenA, 5L).entries.stream().filter(entry -> entry.paintColor != null).count());
        for (String reserved : Arrays.asList("advent-weekly-prayer", "advent-mass-bonus")) {
            try { service.check(tokenA, 5L, date, reserved, true); fail("Reserved credit was checked directly"); }
            catch (CampaignService.InvalidCampaignException expected) { }
        }
        identity("ROLE_ADMIN");
        try { service.checkAsAdmin(tokenA, 5L, "2027-01-03", key, true); fail("Closing day was checked"); }
        catch (CampaignService.InvalidCampaignException expected) { }
    }
    @Test public void legacyPrayerTextAndItsChosenColorAreShownOnSunday() {
        advent();
        String prayerKey = "advent-weekly-prayer", sunday = "2026-11-29", weekday = "2026-12-02";
        CampaignFlowerEntry oldPrayer = new CampaignFlowerEntry();
        oldPrayer.setCampaignId(5L); oldPrayer.setStudentId(7L); oldPrayer.setDate(weekday); oldPrayer.setItemKey(prayerKey);
        oldPrayer.setPrayerText("Lạy Chúa, xin giúp con."); oldPrayer.setCompleted(true); oldPrayer.setPaintColor("#EF5350");
        saved.put(entryKey(7L, weekday, prayerKey), oldPrayer);
        CampaignFlowerEntry oldPaint = new CampaignFlowerEntry();
        oldPaint.setCampaignId(5L); oldPaint.setStudentId(7L); oldPaint.setDate(sunday); oldPaint.setItemKey(prayerKey);
        oldPaint.setPaintColor("#FFE082");
        saved.put(entryKey(7L, sunday, prayerKey), oldPaint);

        List<CampaignFlowerDto.Entry> garden = service.garden(tokenA, 5L).entries;
        assertEquals(1, garden.size());
        assertEquals(sunday, garden.get(0).date);
        assertEquals("#EF5350", garden.get(0).paintColor);
        assertEquals(oldPrayer.getPrayerText(), service.sheet(tokenA, 5L, 0).entries.get(0).prayerText);

        CampaignFlowerDto.Entry erased = service.erasePetal(tokenA, 5L, sunday, prayerKey).entries.get(0);
        assertNull(erased.paintColor);
        assertTrue(erased.completed);
        assertEquals(oldPrayer.getPrayerText(), erased.prayerText);
        assertEquals(sunday, service.savePrayer(tokenA, 5L, 0, "Lạy Chúa, xin giúp con yêu thương.").date);
        assertEquals(1, saved.values().stream().filter(entry -> entry.getPrayerText() != null).count());
    }
    @Test public void prayerHttpValidatesLimitsWeekAndQrOwnership() throws Exception {
        advent();
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestPublicCampaignFlowerController.class)).build();
        String route = "/public/campaign-flower/" + tokenA + "/campaigns/5/prayers/";
        for (String text : Arrays.asList(String.join(" ", Collections.nCopies(26, "a")), String.join("", Collections.nCopies(121, "a")))) {
            mvc.perform(put(route + "0").contentType("application/json").content(new ObjectMapper().writeValueAsString(Collections.singletonMap("text", text))))
                    .andExpect(status().isBadRequest());
        }
        for (int week : Arrays.asList(-1, 1, 5)) {
            mvc.perform(put(route + week).contentType("application/json").content("{\"text\":\"Lạy Chúa\"}"))
                    .andExpect(status().isBadRequest());
        }
        assertTrue(saved.isEmpty());
        mvc.perform(put(route + "0").contentType("application/json;charset=UTF-8")
                .content("{\"text\":\"Lạy Chúa Hài Đồng, xin cho con biết sẻ chia.\",\"studentId\":9,\"completed\":true,\"credits\":100}"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"));
        assertEquals(7L, saved.values().iterator().next().getStudentId().longValue());
        assertTrue(service.sheet(tokenB, 5L, 0).entries.isEmpty());
        assertEquals("Lạy Chúa Hài Đồng, xin cho con biết sẻ chia.", service.sheet(tokenA, 5L, 0).entries.get(0).prayerText);
        denied(() -> service.savePrayerAsAdmin(tokenA, 5L, 1, "Lạy Chúa"));
        identity("ROLE_ADMIN"); assertTrue(service.savePrayerAsAdmin(tokenA, 5L, 1, "Lạy Chúa").completed);
        assertEquals(1, service.sheet(tokenA, 5L, 1).entries.size());
    }
    @Test public void coloringSpendsOnlyEarnedDailyCreditsAndAllowsChoosingAnyPetal() {
        String other = addPractice();
        try { service.paint(tokenA, 5L, today, other, "#F48FB1"); fail("No credit"); } catch (CampaignService.InvalidCampaignException expected) { }
        service.check(tokenA, 5L, today, key, true);
        CampaignFlowerDto.Garden garden = service.paint(tokenA, 5L, today, other, "#F48FB1");
        assertEquals(1, garden.entries.stream().filter(e -> e.paintColor != null).count());
        assertFalse(saved.get(entryKey(7L, today, other)).isCompleted());
        service.paint(tokenA, 5L, today, other, "#81D4FA");
        assertEquals("#81D4FA", saved.get(entryKey(7L, today, other)).getPaintColor());
        try { service.paint(tokenA, 5L, today, key, "#EF5350"); fail("Overspend"); } catch (CampaignService.InvalidCampaignException expected) { }
        try { service.paint(tokenB, 5L, today, other, "#EF5350"); fail("Other participant's credit"); } catch (CampaignService.InvalidCampaignException expected) { }
        assertEquals(2, service.garden(tokenA, 5L).entries.size()); assertTrue(service.garden(tokenB, 5L).entries.isEmpty());
        verify(access, atLeastOnce()).lockByTokenHash(StudentMarkShareSupport.hashToken(tokenA));
    }
    @Test public void removingCompletionRemovesExcessPaintAndResetRestoresCreditsWithoutErasingChecks() {
        String other = addPractice(); service.check(tokenA, 5L, today, key, true); service.paint(tokenA, 5L, today, other, "#EF5350");
        service.check(tokenA, 5L, today, key, false); assertNull(saved.get(entryKey(7L, today, other)).getPaintColor());
        service.check(tokenA, 5L, today, key, true); service.paint(tokenA, 5L, today, other, "#B39DDB");
        service.check(tokenB, 5L, today, key, true); service.paint(tokenB, 5L, today, key, "#80CBC4");
        CampaignFlowerDto.Garden reset = service.resetPaint(tokenA, 5L);
        assertEquals(1, reset.entries.stream().filter(e -> e.completed).count());
        assertEquals(0, reset.entries.stream().filter(e -> e.paintColor != null).count());
        assertEquals("#80CBC4", saved.get(entryKey(9L, today, key)).getPaintColor());
        service.paint(tokenA, 5L, today, key, "#FFE082");
        assertEquals("#FFE082", saved.get(entryKey(7L, today, key)).getPaintColor());
    }
    @Test public void addingAndReorderingPracticesPreservesColorByStableKey() {
        service.check(tokenA, 5L, today, key, true); service.paint(tokenA, 5L, today, key, "#FFB74D");
        addPractice(); Collections.reverse(campaign.getFlowerItems());
        assertEquals("#FFB74D", service.garden(tokenA, 5L).entries.get(0).paintColor);
        campaign.getFlowerItems().removeIf(item -> key.equals(item.getItemKey()));
        assertTrue(service.garden(tokenA, 5L).entries.isEmpty());
        try { service.paint(tokenA, 5L, today, key, "#FFB74D"); fail("Retired item"); } catch (CampaignService.InvalidCampaignException expected) { }
    }
    @Test public void erasingOnePetalPreservesOtherPetalsDaysOwnersAndAllChecks() {
        String other = addPractice();
        service.check(tokenA, 5L, today, key, true); service.check(tokenA, 5L, today, other, true);
        service.paint(tokenA, 5L, today, key, "#EF5350"); service.paint(tokenA, 5L, today, other, "#81D4FA");
        service.check(tokenB, 5L, today, key, true); service.paint(tokenB, 5L, today, key, "#80CBC4");
        String yesterday = LocalDate.parse(today).minusDays(1).toString();
        CampaignFlowerEntry earlier = new CampaignFlowerEntry(); earlier.setCampaignId(5L); earlier.setStudentId(7L);
        earlier.setDate(yesterday); earlier.setItemKey(key); earlier.setCompleted(true); earlier.setPaintColor("#F48FB1");
        saved.put(entryKey(7L, yesterday, key), earlier);
        CampaignFlowerDto.Garden reset = service.erasePetal(tokenA, 5L, today, key);
        assertEquals(3, reset.entries.stream().filter(e -> e.completed).count());
        assertEquals(1, reset.entries.stream().filter(e -> today.equals(e.date) && e.paintColor != null).count());
        assertNull(saved.get(entryKey(7L, today, key)).getPaintColor());
        assertEquals("#81D4FA", saved.get(entryKey(7L, today, other)).getPaintColor());
        assertEquals("#F48FB1", earlier.getPaintColor());
        assertEquals("#80CBC4", saved.get(entryKey(9L, today, key)).getPaintColor());
        int size = saved.size(); service.erasePetal(tokenA, 5L, today, key); service.erasePetal(tokenA, 5L, yesterday, other);
        assertEquals(size, saved.size());
        service.paint(tokenA, 5L, today, key, "#FFE082");
        assertEquals("#FFE082", saved.get(entryKey(7L, today, key)).getPaintColor());
        assertTrue(saved.get(entryKey(7L, today, other)).isCompleted()); assertEquals("#F48FB1", earlier.getPaintColor());
        verify(access, atLeastOnce()).lockByTokenHash(StudentMarkShareSupport.hashToken(tokenA));
    }
    @Test public void erasingPetalRejectsInvalidDatesKeysQrAndInactiveOwnersBeforeWrites() {
        for (String date : Arrays.asList(null, "", "bad", "2026-02-30", LocalDate.parse(today).minusDays(3).toString(),
                LocalDate.parse(today).plusDays(1).toString(), LocalDate.parse(today).plusDays(11).toString())) {
            try { service.erasePetal(tokenA, 5L, date, key); fail("Invalid reset date accepted"); }
            catch (CampaignService.InvalidCampaignException expected) { }
        }
        for (String invalidKey : Arrays.asList(null, "", "retired")) {
            try { service.erasePetal(tokenA, 5L, today, invalidKey); fail("Invalid key accepted"); }
            catch (CampaignService.InvalidCampaignException expected) { }
        }
        try { service.erasePetal("bad", 5L, today, key); fail("Invalid QR accepted"); }
        catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        studentA.setActive(false);
        try { service.erasePetal(tokenA, 5L, today, key); fail("Inactive owner accepted"); }
        catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        verify(entries, never()).saveAndFlush(any(CampaignFlowerEntry.class)); verify(entries, never()).flush();
    }
    @Test public void erasingPetalHttpUsesQrOwnershipDateAndKeyInPath() throws Exception {
        service.check(tokenA, 5L, today, key, true); service.paint(tokenA, 5L, today, key, "#EF5350");
        service.check(tokenB, 5L, today, key, true); service.paint(tokenB, 5L, today, key, "#80CBC4");
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestPublicCampaignFlowerController.class)).build();
        String path = "/public/campaign-flower/" + tokenA + "/campaigns/5/garden/" + today + "/" + key;
        mvc.perform(delete(path).contentType("application/json").content("{\"studentId\":9,\"date\":\"1900-01-01\"}"))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"));
        assertNull(saved.get(entryKey(7L, today, key)).getPaintColor());
        assertTrue(saved.get(entryKey(7L, today, key)).isCompleted());
        assertEquals("#80CBC4", saved.get(entryKey(9L, today, key)).getPaintColor());
        mvc.perform(get(path)).andExpect(status().isMethodNotAllowed());
    }
    @Test public void previousDaysCanSpendExistingCreditButFutureInvalidDatesAndUnapprovedColorsCannot() {
        String yesterday = LocalDate.parse(today).minusDays(1).toString();
        CampaignFlowerEntry previous = new CampaignFlowerEntry(); previous.setCampaignId(5L); previous.setStudentId(7L); previous.setDate(yesterday); previous.setItemKey(key); previous.setCompleted(true);
        saved.put(entryKey(7L, yesterday, key), previous);
        service.paint(tokenA, 5L, yesterday, key, "#EF5350");
        assertEquals("#EF5350", service.garden(tokenA, 5L).entries.get(0).paintColor);
        for (String invalidDate : Arrays.asList("bad", "2026-02-30", LocalDate.parse(today).plusDays(1).toString())) {
            try { service.paint(tokenA, 5L, invalidDate, key, "#EF5350"); fail("Invalid date"); } catch (CampaignService.InvalidCampaignException expected) { }
        }
        for (String color : Arrays.asList(null, "red", "#000000", "url(javascript:alert(1))")) {
            try { service.paint(tokenA, 5L, yesterday, key, color); fail("Invalid palette"); } catch (CampaignService.InvalidCampaignException expected) { }
        }
        try { service.resetPaint("bad", 5L); fail("Invalid QR reset"); } catch (CampaignFlowerService.InvalidStudentQrException expected) { }
    }
    @Test public void gardenHttpDoesNotTrustStudentOrCreditFieldsInTheRequest() throws Exception {
        service.check(tokenA, 5L, today, key, true);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestPublicCampaignFlowerController.class)).build();
        String base = "/public/campaign-flower/" + tokenA + "/campaigns/5/garden";
        mvc.perform(put(base + "/" + today + "/" + key).contentType("application/json").content("{\"color\":\"#EF5350\",\"studentId\":9,\"credits\":100}"))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"));
        assertEquals("#EF5350", saved.get(entryKey(7L, today, key)).getPaintColor()); assertEquals(1, saved.size());
        mvc.perform(post(base + "/reset")).andExpect(status().isOk()); assertTrue(saved.get(entryKey(7L, today, key)).isCompleted());
        mvc.perform(get(base)).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"));
    }
    private static User student(Long id, String code) {
        User user = new User(); user.setId(id); user.setUsername(code);
        Role role = new Role(); role.setName("ROLE_STUDENT"); user.getRoles().add(role);
        Person person = new Person(); person.setPatron("Đa Minh"); person.setLastName("Nguyễn Văn"); person.setFirstName("An"); person.setPhoneNumber("private-phone");
        person.setEnrollmentClassId(12); user.setPerson(person); return user;
    }
    private void bind(String token, User student) {
        CampaignFlowerAccess value = new CampaignFlowerAccess(); value.setStudent(student); value.setToken(token); value.setTokenHash(StudentMarkShareSupport.hashToken(token));
        when(access.findByTokenHash(value.getTokenHash())).thenReturn(value); when(access.lockByTokenHash(value.getTokenHash())).thenReturn(value);
    }
    private static void identity(String role) { SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("test", "unused", Collections.singletonList(new SimpleGrantedAuthority(role)))); }
    @Test public void qrCanOnlyBeIssuedByExistingStudentManagers() {
        RestCampaignFlowerAccessController controller = context.getBean(RestCampaignFlowerAccessController.class);
        CampaignFlowerDto.AccessRequest request = new CampaignFlowerDto.AccessRequest(); request.studentCode = studentA.getUsername();
        for (String role : Arrays.asList("ROLE_STUDENT", "ROLE_USER", "ROLE_STAFF", "ROLE_VIEWER")) {
            identity(role);
            try { controller.issue(request); fail("Unauthorized QR issuance"); } catch (AccessDeniedException expected) { }
            try { service.issue(request.studentCode); fail("Unauthorized service issuance"); } catch (AccessDeniedException expected) { }
        }
        verifyZeroInteractions(users);
        when(users.findByUsernameAndPerson("hs0007")).thenReturn(studentA);
        for (String role : Arrays.asList("ROLE_ADMIN", "ROLE_EDUCATION_MANAGEMENT", "ROLE_STUDENT_MANAGEMENT")) {
            identity(role); assertTrue(StudentMarkShareSupport.validToken(controller.issue(request).getBody().token));
        }
    }
    @Test public void redisplayingQrPreservesItsExistingToken() {
        identity("ROLE_ADMIN"); when(users.findByUsernameAndPerson("hs0007")).thenReturn(studentA);
        CampaignFlowerAccess existing = new CampaignFlowerAccess(); existing.setStudent(studentA); existing.setToken(tokenA);
        when(access.findByStudentId(7L)).thenReturn(existing);
        assertEquals(tokenA, service.issue("hs0007").token); verify(access, never()).saveAndFlush(any(CampaignFlowerAccess.class));
    }
    @Test public void eachQrReadsAndWritesOnlyItsOwnStudent() throws Exception {
        service.check(tokenA, 5L, today, key, true); service.check(tokenB, 5L, today, key, false);
        CampaignFlowerDto.Sheet a = service.sheet(tokenA, 5L, 0), b = service.sheet(tokenB, 5L, 0);
        assertTrue(a.entries.get(0).completed); assertFalse(b.entries.get(0).completed); assertEquals(2, saved.size());
        service.check(tokenA, 5L, today, key, false); assertFalse(service.sheet(tokenA, 5L, 0).entries.get(0).completed); assertEquals(2, saved.size());
        assertEquals("Đa Minh", a.student.saintName); assertEquals("Nguyễn Văn An", a.student.fullName);
        assertEquals(Collections.singletonList("Thiếu Nhi 1"), a.student.classes);
        assertEquals("Thiếu Nhi 1", a.student.primaryClassName);
        EnrolmentClass extra = new EnrolmentClass(); extra.setName("Ca đoàn"); extra.setSchoolId(2);
        when(context.getBean(EnrolmentClassRepository.class).findOne(11L)).thenReturn(extra);
        studentA.setEnrollmentClassIds(Collections.singleton(11L));
        CampaignFlowerDto.Student withExtraClass = service.sheet(tokenA, 5L, 0).student;
        assertEquals(Arrays.asList("Ca đoàn", "Thiếu Nhi 1"), withExtraClass.classes);
        assertEquals("Thiếu Nhi 1", withExtraClass.primaryClassName);
        studentA.getPerson().setEnrollmentClassId(null);
        assertNull(service.sheet(tokenA, 5L, 0).student.primaryClassName);
        JsonNode studentJson = new ObjectMapper().valueToTree(a.student);
        assertFalse(studentJson.has("phoneNumber")); assertFalse(studentJson.has("password")); assertFalse(studentJson.has("email"));
        verify(entries, atLeastOnce()).findByCampaignIdAndStudentIdAndDateAndItemKey(5L, 7L, today, key);
    }
    @Test public void futureAndNonCampaignCellsCannotBeChanged() {
        for (String day : Arrays.asList(LocalDate.parse(campaign.getStartDate()).minusDays(1).toString(),
                LocalDate.parse(today).plusDays(1).toString(), LocalDate.parse(campaign.getEndDate()).plusDays(1).toString(), "2026-02-30", "bad")) {
            for (boolean checked : new boolean[]{true, false}) {
                try { service.check(tokenA, 5L, day, key, checked); fail("Invalid date accepted"); } catch (CampaignService.InvalidCampaignException expected) { }
            }
        }
        try { service.check(tokenA, 5L, today, "other-item", true); fail("Unknown practice"); } catch (CampaignService.InvalidCampaignException expected) { }
        try { service.check(tokenA, 5L, today, key, null); fail("Missing completion"); } catch (CampaignService.InvalidCampaignException expected) { }
        verify(entries, never()).saveAndFlush(any(CampaignFlowerEntry.class));
    }
    @Test public void studentCanCatchUpAcrossAdventWeeksAndPaintWithTheEarnedCredit() {
        advent();
        String previousWeekDay = "2026-12-01";
        ReflectionTestUtils.setField(service, "clock", Clock.fixed(Instant.parse("2026-12-07T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        assertTrue(service.check(tokenA, 5L, previousWeekDay, key, true).completed);
        assertTrue(service.sheet(tokenA, 5L, 0).entries.get(0).completed);
        assertTrue(service.sheet(tokenB, 5L, 0).entries.isEmpty());
        service.paint(tokenA, 5L, previousWeekDay, key, "#EF5350");
        assertEquals("#EF5350", saved.get(entryKey(7L, previousWeekDay, key)).getPaintColor());
        assertFalse(service.check(tokenA, 5L, previousWeekDay, key, false).completed);
        assertNull(saved.get(entryKey(7L, previousWeekDay, key)).getPaintColor());

        ReflectionTestUtils.setField(service, "clock", Clock.fixed(Instant.parse("2027-01-03T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        assertTrue(service.check(tokenA, 5L, "2027-01-02", key, true).completed);
        try { service.check(tokenA, 5L, "2027-01-03", key, true); fail("Closing day has no practice cells"); }
        catch (CampaignService.InvalidCampaignException expected) { }
        ReflectionTestUtils.setField(service, "clock", Clock.fixed(Instant.parse("2027-01-04T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh")));
        try { service.check(tokenA, 5L, "2027-01-02", key, false); fail("Ended campaign accepted a student edit"); }
        catch (CampaignService.InvalidCampaignException expected) { }
        assertTrue(service.sheet(tokenA, 5L, 4).entries.get(0).completed);
    }
    @Test public void authenticatedAdminCanCheckAndUncheckEveryCampaignDayAndRecordsTheActor() {
        identity("ROLE_ADMIN");
        for (String day : Arrays.asList(campaign.getStartDate(), LocalDate.parse(today).minusDays(1).toString(),
                today, LocalDate.parse(today).plusDays(1).toString(), campaign.getEndDate())) {
            assertTrue(service.checkAsAdmin(tokenA, 5L, day, key, true).completed);
            CampaignFlowerEntry entry = saved.get(entryKey(7L, day, key));
            assertEquals("test", entry.getCreatedBy()); assertEquals("test", entry.getModifiedBy());
            assertFalse(service.checkAsAdmin(tokenA, 5L, day, key, false).completed);
            assertEquals("test", entry.getModifiedBy());
        }
        assertEquals(5, saved.size());
        verify(access, atLeastOnce()).lockByTokenHash(StudentMarkShareSupport.hashToken(tokenA));
        assertTrue(service.sheet(tokenB, 5L, 0).entries.isEmpty());
    }
    @Test public void adminUpdatesPreserveOriginalCreatorAndReconcilePastPaint() {
        service.check(tokenA, 5L, today, key, true);
        identity("ROLE_ADMIN"); service.checkAsAdmin(tokenA, 5L, today, key, false);
        CampaignFlowerEntry existing = saved.get(entryKey(7L, today, key));
        assertEquals(studentA.getUsername(), existing.getCreatedBy()); assertEquals("test", existing.getModifiedBy());
        String yesterday = LocalDate.parse(today).minusDays(1).toString();
        service.checkAsAdmin(tokenA, 5L, yesterday, key, true);
        service.paint(tokenA, 5L, yesterday, key, "#EF5350");
        assertEquals("#EF5350", saved.get(entryKey(7L, yesterday, key)).getPaintColor());
        service.checkAsAdmin(tokenA, 5L, yesterday, key, false);
        assertNull(saved.get(entryKey(7L, yesterday, key)).getPaintColor());
    }
    @Test public void nonAdminAndUnauthenticatedIdentitiesCannotUseTheAdminOverride() {
        RestCampaignFlowerAccessController controller = context.getBean(RestCampaignFlowerAccessController.class);
        CampaignFlowerDto.CheckRequest request = new CampaignFlowerDto.CheckRequest(); request.completed = true;
        String yesterday = LocalDate.parse(today).minusDays(1).toString();
        for (String role : Arrays.asList("ROLE_EDUCATION_MANAGEMENT", "ROLE_STUDENT_MANAGEMENT", "ROLE_VIEWER", "ROLE_STUDENT", "ROLE_USER", "ROLE_STAFF")) {
            identity(role);
            denied(() -> service.checkAsAdmin(tokenA, 5L, yesterday, key, true));
            denied(() -> controller.checkAsAdmin(tokenA, 5L, yesterday, key, request));
        }
        SecurityContextHolder.clearContext();
        denied(() -> service.checkAsAdmin(tokenA, 5L, yesterday, key, true));
        identity("ROLE_ADMIN"); SecurityContextHolder.getContext().getAuthentication().setAuthenticated(false);
        // This isolated method-security context has no login AuthenticationManager.
        CampaignFlowerService target = org.springframework.test.util.AopTestUtils.getUltimateTargetObject(service);
        denied(() -> target.checkAsAdmin(tokenA, 5L, yesterday, key, true));
        SecurityContextHolder.getContext().setAuthentication(new AnonymousAuthenticationToken("test", "anonymous",
                Collections.singletonList(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        denied(() -> service.checkAsAdmin(tokenA, 5L, yesterday, key, true));
        verify(entries, never()).saveAndFlush(any(CampaignFlowerEntry.class));
        assertTrue(saved.isEmpty());
    }
    @Test public void adminOverrideStillRejectsInvalidBoundsKeysCompletionQrAndInactiveParticipants() {
        identity("ROLE_ADMIN");
        for (String day : Arrays.asList(null, "", "bad", "2026-02-30", "2026-2-03",
                LocalDate.parse(campaign.getStartDate()).minusDays(1).toString(), LocalDate.parse(campaign.getEndDate()).plusDays(1).toString())) {
            for (boolean completed : new boolean[]{true, false}) {
                try { service.checkAsAdmin(tokenA, 5L, day, key, completed); fail("Invalid Admin date accepted"); }
                catch (CampaignService.InvalidCampaignException expected) { }
            }
        }
        for (String invalidKey : Arrays.asList(null, "", "retired")) {
            try { service.checkAsAdmin(tokenA, 5L, today, invalidKey, true); fail("Invalid Admin item accepted"); }
            catch (CampaignService.InvalidCampaignException expected) { }
        }
        try { service.checkAsAdmin(tokenA, 5L, today, key, null); fail("Missing completion accepted"); }
        catch (CampaignService.InvalidCampaignException expected) { }
        try { service.checkAsAdmin("bad", 5L, today, key, true); fail("Invalid Admin QR accepted"); }
        catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        try { service.checkAsAdmin(tokenA, 404L, today, key, true); fail("Unknown campaign accepted"); }
        catch (CampaignService.CampaignNotFoundException expected) { }
        studentA.setActive(false);
        try { service.checkAsAdmin(tokenA, 5L, today, key, true); fail("Inactive participant accepted"); }
        catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        verify(entries, never()).saveAndFlush(any(CampaignFlowerEntry.class));
    }
    @Test public void adminHttpUsesTheQrOwnerAndReturnsValidationErrors() throws Exception {
        identity("ROLE_ADMIN");
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestCampaignFlowerAccessController.class)).build();
        String path = "/api/campaign-flower/" + tokenA + "/campaigns/5/entries/";
        String yesterday = LocalDate.parse(today).minusDays(1).toString();
        mvc.perform(put(path + yesterday + "/" + key).contentType("application/json").content("{\"completed\":true,\"studentId\":9,\"isAdmin\":false}"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"));
        assertTrue(saved.get(entryKey(7L, yesterday, key)).isCompleted());
        assertNull(saved.get(entryKey(9L, yesterday, key)));
        MvcResult invalid = mvc.perform(put(path + LocalDate.parse(campaign.getEndDate()).plusDays(1) + "/" + key)
                .contentType("application/json").content("{\"completed\":true}"))
                .andExpect(status().isBadRequest()).andReturn();
        assertTrue(new ObjectMapper().readTree(invalid.getResponse().getContentAsString()).has("message"));
        identity("ROLE_EDUCATION_MANAGEMENT");
        try {
            mvc.perform(put(path + yesterday + "/" + key).contentType("application/json").content("{\"completed\":false,\"isAdmin\":true}"));
            fail("Non-Admin HTTP override accepted");
        } catch (Exception expected) {
            Throwable cause = expected;
            while (cause.getCause() != null) { cause = cause.getCause(); }
            assertTrue(cause instanceof AccessDeniedException);
        }
        assertTrue(saved.get(entryKey(7L, yesterday, key)).isCompleted());
    }
    @Test public void publicChecksStillRejectFutureDaysForAdminsAndIgnoreSpoofedOverrideFields() throws Exception {
        identity("ROLE_ADMIN");
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestPublicCampaignFlowerController.class)).build();
        String path = "/public/campaign-flower/" + tokenA + "/campaigns/5/entries/";
        for (String day : Arrays.asList(LocalDate.parse(campaign.getStartDate()).minusDays(1).toString(), LocalDate.parse(today).plusDays(1).toString())) {
            try { service.check(tokenA, 5L, day, key, true); fail("Public service gained Admin date override"); }
            catch (CampaignService.InvalidCampaignException expected) { }
            mvc.perform(put(path + day + "/" + key).contentType("application/json")
                    .content("{\"completed\":true,\"isAdmin\":true,\"allowOtherDays\":true,\"studentId\":9}"))
                    .andExpect(status().isBadRequest());
        }
        assertTrue(saved.isEmpty());
        assertTrue(service.check(tokenA, 5L, today, key, true).completed);
        assertEquals(studentA.getUsername(), saved.get(entryKey(7L, today, key)).getCreatedBy());
    }
    private void denied(Runnable action) {
        try { action.run(); fail("Admin override must require authenticated ROLE_ADMIN"); }
        catch (AccessDeniedException expected) { }
        catch (org.springframework.security.authentication.AuthenticationCredentialsNotFoundException expected) { }
    }
    @Test public void invalidQrAndDisabledStudentsCannotReadOrWrite() {
        for (String token : Arrays.asList("hs0007", "bad", tokenA.substring(1), String.join("", Collections.nCopies(43, "z")))) {
            try { service.landing(token); fail("Invalid QR"); } catch (CampaignFlowerService.InvalidStudentQrException expected) { }
            try { service.check(token, 5L, today, key, true); fail("Invalid QR write"); } catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        }
        studentA.setActive(false);
        try { service.sheet(tokenA, 5L, 0); fail("Disabled student"); } catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        try { service.check(tokenA, 5L, today, key, true); fail("Disabled student write"); } catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        verifyZeroInteractions(entries);
    }
    @Test public void publicHttpRequiresQrAndLetsTheStudentCatchUpUntilToday() throws Exception {
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestPublicCampaignFlowerController.class)).build();
        mvc.perform(get("/public/campaign-flower/hs0007")).andExpect(status().isNotFound());
        mvc.perform(get("/public/campaign-flower/" + tokenA)).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"));
        String path = "/public/campaign-flower/" + tokenA + "/campaigns/5/entries/";
        mvc.perform(put(path + today + "/" + key).contentType("application/json").content("{\"completed\":true,\"studentId\":9}")).andExpect(status().isOk());
        assertEquals(7L, saved.values().iterator().next().getStudentId().longValue());
        String yesterday = LocalDate.parse(today).minusDays(1).toString();
        mvc.perform(put(path + yesterday + "/" + key).contentType("application/json").content("{\"completed\":true}")).andExpect(status().isOk());
        assertTrue(saved.get(entryKey(7L, yesterday, key)).isCompleted());
        mvc.perform(put(path + yesterday + "/" + key).contentType("application/json").content("{\"completed\":false}")).andExpect(status().isOk());
        assertFalse(saved.get(entryKey(7L, yesterday, key)).isCompleted());
        mvc.perform(put(path + LocalDate.parse(today).plusDays(1) + "/" + key).contentType("application/json").content("{\"completed\":true}")).andExpect(status().isBadRequest());
        mvc.perform(get("/public/campaign-flower/" + tokenA + "/campaigns/5").param("week", "-1")).andExpect(status().isBadRequest());
    }
    @Test public void printedStudentCardCanOpenItsOwnSheetWithoutLogin() throws Exception {
        when(users.findByUsernameAndPerson("hs0007")).thenReturn(studentA);
        CampaignFlowerAccess existing = new CampaignFlowerAccess(); existing.setStudent(studentA); existing.setToken(tokenA);
        when(access.findByStudentId(7L)).thenReturn(existing);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(context.getBean(RestPublicCampaignFlowerController.class)).build();
        MvcResult result = mvc.perform(post("/public/campaign-flower/scan").contentType("application/json").content("{\"studentCode\":\"  hs0007  \"}"))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store, max-age=0"))
            .andReturn();
        JsonNode json = new ObjectMapper().readTree(result.getResponse().getContentAsString());
        assertEquals(tokenA, json.get("token").asText());
        assertEquals("Nguyễn Văn An", json.get("student").get("fullName").asText());
        assertEquals(tokenA, service.scan("hs0007").token);
        verify(access, never()).saveAndFlush(any(CampaignFlowerAccess.class));
    }
    @Test public void firstScanCreatesAccessAndUnknownOrInactiveCardsAreRejected() {
        when(users.findByUsernameAndPerson("hs0009")).thenReturn(studentB);
        assertTrue(StudentMarkShareSupport.validToken(service.scan("hs0009").token));
        for (String code : Arrays.asList("", "unknown", "https://example.org/card", String.join("", Collections.nCopies(101, "a")), "hs\n0009")) {
            try { service.scan(code); fail("Invalid card accepted"); } catch (CampaignFlowerService.InvalidStudentQrException expected) { }
        }
        studentB.getRoles().clear();
        assertTrue(StudentMarkShareSupport.validToken(service.scan("hs0009").token));
        studentA.setActive(false); when(users.findByUsernameAndPerson("hs0007")).thenReturn(studentA);
        try { service.scan("hs0007"); fail("Inactive student accepted"); } catch (CampaignFlowerService.InvalidStudentQrException expected) { }
    }
    @Test public void directoryCodesAllowManagersAndOtherRolesToCompleteOnlyTheirOwnFlower() {
        when(users.findByUsernameAndPerson("hs0007")).thenReturn(studentA);
        CampaignFlowerAccess existing = new CampaignFlowerAccess(); existing.setStudent(studentA); existing.setToken(tokenA);
        when(access.findByStudentId(7L)).thenReturn(existing);
        for (String roleName : Arrays.asList("ROLE_ADMIN", "ROLE_EDUCATION_MANAGEMENT", "ROLE_STUDENT_MANAGEMENT", "ROLE_STAFF", "ROLE_VIEWER", "ROLE_USER", "")) {
            studentA.getRoles().clear();
            if (!roleName.isEmpty()) { Role role = new Role(); role.setName(roleName); studentA.getRoles().add(role); }
            assertEquals(tokenA, service.scan("hs0007").token);
            assertEquals("hs0007", service.landing(tokenA).student.studentCode);
            service.check(tokenA, 5L, today, key, true);
            assertTrue(service.sheet(tokenA, 5L, 0).entries.get(0).completed);
            assertEquals(7L, saved.values().iterator().next().getStudentId().longValue());
            assertTrue(service.sheet(tokenB, 5L, 0).entries.isEmpty());
            try { service.check(tokenA, 5L, LocalDate.parse(today).plusDays(1).toString(), key, false); fail("Manager edited a future day"); }
            catch (CampaignService.InvalidCampaignException expected) { }
        }
    }
}
