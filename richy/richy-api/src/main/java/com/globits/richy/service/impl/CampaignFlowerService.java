package com.globits.richy.service.impl;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import javax.persistence.*;
import org.joda.time.LocalDateTime;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.annotation.Secured;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.ResponseStatus;
import com.globits.core.domain.Person;
import com.globits.security.domain.User;
import com.globits.security.repository.UserRepository;
import com.globits.richy.domain.*;
import com.globits.richy.dto.*;
import com.globits.richy.repository.*;

@Service
@Transactional
public class CampaignFlowerService {
    @Autowired private UserRepository users;
    @Autowired private EnrolmentClassRepository classes;
    @Autowired private CampaignRepository campaigns;
    @Autowired private CampaignFlowerAccessRepository accessRepository;
    @Autowired private CampaignFlowerEntryRepository entries;
    @PersistenceContext private EntityManager entityManager;
    private Clock clock = Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));
    private LocalDate today() { return LocalDate.now(clock); }

    @Secured({"ROLE_ADMIN", "ROLE_EDUCATION_MANAGEMENT", "ROLE_STUDENT_MANAGEMENT"})
    public CampaignFlowerDto.Access issue(String studentCode) {
        return issueAccess(findStudent(studentCode));
    }

    // Existing printed student cards contain the student code rather than a URL.
    public CampaignFlowerDto.Access scan(String studentCode) {
        return issueAccess(findStudent(studentCode));
    }

    private User findStudent(String studentCode) {
        String code = studentCode == null ? "" : studentCode.trim();
        if (code.isEmpty() || code.length() > 100 || code.chars().anyMatch(Character::isISOControl) || code.contains("://")) { throw new InvalidStudentQrException(); }
        User student = users.findByUsernameAndPerson(code);
        requireParticipant(student); return student;
    }

    private CampaignFlowerDto.Access issueAccess(User student) {
        // Serialize first-time issuance as well as redisplaying an existing card.
        entityManager.lock(student, LockModeType.PESSIMISTIC_WRITE);
        CampaignFlowerAccess access = accessRepository.findByStudentId(student.getId());
        if (access == null) {
            access = new CampaignFlowerAccess(); access.setStudent(student);
            String token = StudentMarkShareSupport.newToken();
            access.setToken(token); access.setTokenHash(StudentMarkShareSupport.hashToken(token));
            access.setCreatedBy("student-qr"); access.setCreateDate(LocalDateTime.now());
            access = accessRepository.saveAndFlush(access);
        }
        CampaignFlowerDto.Access dto = new CampaignFlowerDto.Access();
        dto.token = access.getToken(); dto.student = profile(student); return dto;
    }

    @Secured({"ROLE_ADMIN", "ROLE_EDUCATION_MANAGEMENT", "ROLE_STUDENT_MANAGEMENT"})
    @Transactional(readOnly = true)
    public String resolveForAttendance(String token) { return access(token, false).getStudent().getUsername(); }

    @Transactional(readOnly = true)
    public CampaignFlowerDto.Landing landing(String token) {
        CampaignFlowerDto.Landing dto = new CampaignFlowerDto.Landing();
        dto.serverTime = System.currentTimeMillis();
        dto.student = profile(access(token, false).getStudent());
        for (Campaign campaign : campaigns.activeCampaigns(today().toString())) { dto.campaigns.add(new CampaignDto(campaign, false)); }
        return dto;
    }

    @Transactional(readOnly = true)
    public CampaignFlowerDto.Sheet sheet(String token, Long campaignId, int week) {
        User student = access(token, false).getStudent(); Campaign campaign = campaign(campaignId);
        SheetWeek dates = new SheetWeek(campaign, week, today());
        CampaignFlowerDto.Sheet dto = new CampaignFlowerDto.Sheet();
        dto.serverTime = System.currentTimeMillis();
        dto.student = profile(student); dto.campaign = new CampaignDto(campaign, true);
        boolean advent = AdventFlowerRules.matches(campaign);
        List<CampaignFlowerEntry> values = entries.findByCampaignIdAndStudentIdAndDateBetween(
                campaignId, student.getId(), dates.first.toString(), dates.last.toString());
        for (CampaignFlowerEntry entry : values) {
            if (!advent || !isPrayer(entry)) { dto.entries.add(entryDto(entry)); }
        }
        if (advent) {
            CampaignFlowerEntry prayer = findWeeklyPrayer(values);
            if (prayer != null) { dto.entries.add(prayerDto(prayer, dates.first.toString())); }
        }
        return dto;
    }

    static final class SheetWeek {
        final int index;
        final int count;
        final LocalDate first;
        final LocalDate last;

        SheetWeek(Campaign campaign, Integer week, LocalDate today) {
            LocalDate start = LocalDate.parse(campaign.getStartDate());
            LocalDate end = LocalDate.parse(AdventFlowerRules.lastPracticeDate(campaign));
            count = (int) ((ChronoUnit.DAYS.between(start, end) + 7) / 7);
            index = week != null ? week : (int) Math.max(0, Math.min(count - 1, ChronoUnit.WEEKS.between(start, today)));
            if (index < 0 || index >= count) { throw new CampaignService.InvalidCampaignException("Tuần hoa thiêng không hợp lệ."); }
            first = start.plusWeeks(index);
            LocalDate weekEnd = first.plusDays(6);
            last = weekEnd.isAfter(end) ? end : weekEnd;
        }
    }

    public CampaignFlowerDto.Entry check(String token, Long campaignId, String date, String itemKey, Boolean completed) {
        return checkEntry(token, campaignId, date, itemKey, completed, false, null);
    }

    @Secured({"ROLE_ADMIN"})
    public CampaignFlowerDto.Entry checkAsAdmin(String token, Long campaignId, String date, String itemKey, Boolean completed) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || authentication instanceof AnonymousAuthenticationToken) {
            throw new AccessDeniedException("Hãy đăng nhập bằng tài khoản Admin để cập nhật ngày khác.");
        }
        return checkEntry(token, campaignId, date, itemKey, completed, true, authentication.getName());
    }

    private CampaignFlowerDto.Entry checkEntry(String token, Long campaignId, String date, String itemKey,
            Boolean completed, boolean allowOtherDays, String actor) {
        User student = access(token, true).getStudent(); Campaign campaign = campaign(campaignId);
        LocalDate day;
        try {
            if (date == null || !date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) { throw new IllegalArgumentException(); }
            day = LocalDate.parse(date);
        } catch (RuntimeException error) { throw new CampaignService.InvalidCampaignException("Ngày hoa thiêng không hợp lệ."); }
        if (completed == null || day.isBefore(LocalDate.parse(campaign.getStartDate())) || day.isAfter(LocalDate.parse(AdventFlowerRules.lastPracticeDate(campaign)))) {
            throw new CampaignService.InvalidCampaignException("Ngày hoặc trạng thái hoa thiêng không hợp lệ trong chiến dịch.");
        }
        if (!allowOtherDays) {
            LocalDate today = today();
            if (today.isAfter(LocalDate.parse(campaign.getEndDate()))) {
                throw new CampaignService.InvalidCampaignException("Chiến dịch đã kết thúc. Em vẫn có thể xem lại phiếu hoa thiêng.");
            }
            if (day.isAfter(today)) {
                throw new CampaignService.InvalidCampaignException("Em chỉ tích hoặc bỏ tích hoa thiêng cho hôm nay và các ngày đã qua.");
            }
        }
        boolean found = false;
        for (int i = 0; i < campaign.getFlowerItems().size(); i++) {
            if (CampaignDto.itemKey(campaign, campaign.getFlowerItems().get(i), i).equals(itemKey)) { found = true; break; }
        }
        if (!found) { throw new CampaignService.InvalidCampaignException("Việc hoa thiêng không còn thuộc chiến dịch. Vui lòng tải lại phiếu."); }
        CampaignFlowerEntry entry = entries.findByCampaignIdAndStudentIdAndDateAndItemKey(campaignId, student.getId(), date, itemKey);
        if (entry == null) {
            entry = new CampaignFlowerEntry(); entry.setCampaignId(campaignId); entry.setStudentId(student.getId());
            entry.setDate(date); entry.setItemKey(itemKey); entry.setCreatedBy(actor == null ? student.getUsername() : actor); entry.setCreateDate(LocalDateTime.now());
        }
        entry.setCompleted(completed); entry.setModifiedBy(actor == null ? student.getUsername() : actor); entry.setModifyDate(LocalDateTime.now());
        entries.saveAndFlush(entry);
        // Removing a check also removes excess paint; colors never create completion credit.
        reconcilePaint(campaign, dayEntries(campaign, student, date));
        return entryDto(entry);
    }

    public CampaignFlowerDto.Entry savePrayer(String token, Long campaignId, int week, String text) {
        return savePrayerEntry(token, campaignId, week, text, false, null);
    }

    @Secured({"ROLE_ADMIN"})
    public CampaignFlowerDto.Entry savePrayerAsAdmin(String token, Long campaignId, int week, String text) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || authentication instanceof AnonymousAuthenticationToken) {
            throw new AccessDeniedException("Hãy đăng nhập bằng tài khoản Admin để cập nhật tuần khác.");
        }
        return savePrayerEntry(token, campaignId, week, text, true, authentication.getName());
    }

    private CampaignFlowerDto.Entry savePrayerEntry(String token, Long campaignId, int week, String text, boolean allowOtherWeeks, String actor) {
        User student = access(token, true).getStudent();
        Campaign campaign = campaign(campaignId);
        if (!AdventFlowerRules.matches(campaign) || week < 0 || week >= 5) {
            throw new CampaignService.InvalidCampaignException("Tuần viết lời nguyện không hợp lệ.");
        }
        LocalDate first = LocalDate.parse(campaign.getStartDate()).plusWeeks(week), last = first.plusDays(6);
        LocalDate today = today();
        if (!allowOtherWeeks && (today.isBefore(first) || today.isAfter(last))) {
            throw new CampaignService.InvalidCampaignException("Em chỉ viết hoặc sửa lời nguyện trong tuần hiện tại.");
        }
        String value = AdventFlowerRules.prayerText(text);
        CampaignFlowerEntry prayer = weeklyPrayer(campaign, student, first);
        if (prayer == null && value.isEmpty()) {
            return prayerDto(null, first.toString());
        }
        if (prayer == null) {
            prayer = entries.findByCampaignIdAndStudentIdAndDateAndItemKey(campaignId, student.getId(), first.toString(), AdventFlowerRules.PRAYER_KEY);
            if (prayer != null) { prayer.setPaintColor(null); }
        }
        if (prayer == null) {
            prayer = new CampaignFlowerEntry(); prayer.setCampaignId(campaignId); prayer.setStudentId(student.getId());
            prayer.setDate(first.toString());
            prayer.setItemKey(AdventFlowerRules.PRAYER_KEY);
            prayer.setCreatedBy(actor == null ? student.getUsername() : actor); prayer.setCreateDate(LocalDateTime.now());
        }
        prayer.setPrayerText(value); prayer.setCompleted(!value.isEmpty());
        if (value.isEmpty()) { prayer.setPaintColor(null); }
        prayer.setModifiedBy(actor == null ? student.getUsername() : actor); prayer.setModifyDate(LocalDateTime.now());
        entries.saveAndFlush(prayer);
        return prayerDto(prayer, first.toString());
    }

    private static final Set<String> PALETTE = new HashSet<>(Arrays.asList(
            "#F48FB1", "#EF5350", "#FFB74D", "#FFE082", "#B39DDB", "#81D4FA", "#80CBC4"));

    private static boolean isPrayer(CampaignFlowerEntry entry) {
        return AdventFlowerRules.PRAYER_KEY.equals(entry.getItemKey());
    }

    private static boolean hasWrittenPrayer(CampaignFlowerEntry entry) {
        return entry != null && entry.getPrayerText() != null && !entry.getPrayerText().trim().isEmpty();
    }

    private static CampaignFlowerEntry findWeeklyPrayer(List<CampaignFlowerEntry> values) {
        // Older prayers were stored under the day of the first save.
        return values.stream().filter(entry -> isPrayer(entry) && entry.getPrayerText() != null)
                .min(Comparator.comparing(CampaignFlowerEntry::getDate)).orElse(null);
    }

    static boolean hasWeeklyPrayer(List<CampaignFlowerEntry> values) {
        return weeklyPrayerText(values) != null;
    }

    static String weeklyPrayerText(List<CampaignFlowerEntry> values) {
        CampaignFlowerEntry prayer = findWeeklyPrayer(values);
        return hasWrittenPrayer(prayer) ? prayer.getPrayerText() : null;
    }

    private CampaignFlowerEntry weeklyPrayer(Campaign campaign, User student, LocalDate sunday) {
        return findWeeklyPrayer(entries.findByCampaignIdAndStudentIdAndDateBetween(
                campaign.getId(), student.getId(), sunday.toString(), sunday.plusDays(6).toString()));
    }

    private static CampaignFlowerDto.Entry prayerDto(CampaignFlowerEntry prayer, String sunday) {
        CampaignFlowerDto.Entry dto = prayer == null ? new CampaignFlowerDto.Entry() : entryDto(prayer);
        dto.date = sunday;
        dto.itemKey = AdventFlowerRules.PRAYER_KEY;
        dto.completed = hasWrittenPrayer(prayer);
        if (!dto.completed) { dto.prayerText = ""; }
        if (!dto.completed || !PALETTE.contains(dto.paintColor)) { dto.paintColor = null; }
        return dto;
    }

    private boolean isSundayPrayerPetal(Campaign campaign, LocalDate day, String itemKey) {
        return AdventFlowerRules.PRAYER_KEY.equals(itemKey) && day.getDayOfWeek() == DayOfWeek.SUNDAY
                && AdventFlowerRules.matches(campaign);
    }

    @Transactional(readOnly = true)
    public CampaignFlowerDto.Garden garden(String token, Long campaignId) {
        return gardenDto(campaign(campaignId), access(token, false).getStudent());
    }

    public CampaignFlowerDto.Garden paint(String token, Long campaignId, String date, String itemKey, String color) {
        // The access row serializes checks, paint and reset for this participant across devices.
        User student = access(token, true).getStudent(); Campaign campaign = campaign(campaignId);
        LocalDate day;
        try { day = LocalDate.parse(date); }
        catch (RuntimeException error) { throw new CampaignService.InvalidCampaignException("Ngày tô hoa không hợp lệ."); }
        if (!day.toString().equals(date) || day.isAfter(today()) || date.compareTo(campaign.getStartDate()) < 0 || date.compareTo(AdventFlowerRules.lastPracticeDate(campaign)) > 0) {
            throw new CampaignService.InvalidCampaignException("Em chỉ tô hoa cho ngày đã đến trong chiến dịch.");
        }
        boolean prayerPetal = isSundayPrayerPetal(campaign, day, itemKey);
        if (!prayerPetal && !paintKeys(campaign).contains(itemKey)) { throw new CampaignService.InvalidCampaignException("Cánh hoa đã thay đổi. Vui lòng mở lại vườn hoa."); }
        String selected = color == null ? "" : color.toUpperCase(Locale.ROOT);
        if (!PALETTE.contains(selected)) { throw new CampaignService.InvalidCampaignException("Hãy chọn một màu trong bảng màu."); }
        if (prayerPetal) {
            CampaignFlowerEntry prayer = weeklyPrayer(campaign, student, day);
            if (!hasWrittenPrayer(prayer)) {
                throw new CampaignService.InvalidCampaignException("Em hãy viết và lưu lời nguyện của tuần này để mở cánh thứ 6.");
            }
            return updatePaint(campaign, student, prayer, selected);
        }
        List<CampaignFlowerEntry> values = dayEntries(campaign, student, date);
        reconcilePaint(campaign, values);
        Set<String> keys = paintKeys(campaign);
        long earned = values.stream().mapToInt(e -> earnedCredits(campaign, e)).sum();
        long used = values.stream().filter(e -> keys.contains(e.getItemKey()) && e.getPaintColor() != null).count();
        CampaignFlowerEntry target = entries.findByCampaignIdAndStudentIdAndDateAndItemKey(campaignId, student.getId(), date, itemKey);
        if ((target == null || target.getPaintColor() == null) && used >= earned) {
            throw new CampaignService.InvalidCampaignException("Em đã dùng hết lượt tô của ngày này. Hãy tích thêm việc em đã thực hiện.");
        }
        if (target == null) {
            target = new CampaignFlowerEntry(); target.setCampaignId(campaignId); target.setStudentId(student.getId());
            target.setDate(date); target.setItemKey(itemKey); target.setCreatedBy(student.getUsername()); target.setCreateDate(LocalDateTime.now());
        }
        return updatePaint(campaign, student, target, selected);
    }

    private CampaignFlowerDto.Garden updatePaint(Campaign campaign, User student, CampaignFlowerEntry target, String color) {
        target.setPaintColor(color); target.setModifiedBy(student.getUsername()); target.setModifyDate(LocalDateTime.now());
        entries.saveAndFlush(target);
        return gardenDto(campaign, student);
    }

    public CampaignFlowerDto.Garden resetPaint(String token, Long campaignId) {
        User student = access(token, true).getStudent(); Campaign campaign = campaign(campaignId);
        for (CampaignFlowerEntry value : allEntries(campaign, student)) {
            if (value.getPaintColor() != null) {
                value.setPaintColor(null); value.setModifiedBy(student.getUsername()); value.setModifyDate(LocalDateTime.now()); entries.save(value);
            }
        }
        entries.flush();
        return gardenDto(campaign, student);
    }

    public CampaignFlowerDto.Garden erasePetal(String token, Long campaignId, String date, String itemKey) {
        User student = access(token, true).getStudent(); Campaign campaign = campaign(campaignId);
        LocalDate day;
        try { day = LocalDate.parse(date); }
        catch (RuntimeException error) { throw new CampaignService.InvalidCampaignException("Ngày xóa màu hoa không hợp lệ."); }
        if (!day.toString().equals(date) || day.isAfter(today()) || date.compareTo(campaign.getStartDate()) < 0 || date.compareTo(AdventFlowerRules.lastPracticeDate(campaign)) > 0) {
            throw new CampaignService.InvalidCampaignException("Em chỉ xóa màu bông hoa của ngày đã đến trong chiến dịch.");
        }
        boolean prayerPetal = isSundayPrayerPetal(campaign, day, itemKey);
        if (!prayerPetal && !paintKeys(campaign).contains(itemKey)) { throw new CampaignService.InvalidCampaignException("Cánh hoa đã thay đổi. Vui lòng mở lại vườn hoa."); }
        CampaignFlowerEntry value = prayerPetal ? weeklyPrayer(campaign, student, day)
                : entries.findByCampaignIdAndStudentIdAndDateAndItemKey(campaignId, student.getId(), date, itemKey);
        if (value != null && value.getPaintColor() != null) {
            return updatePaint(campaign, student, value, null);
        }
        return gardenDto(campaign, student);
    }

    private static Set<String> itemKeys(Campaign campaign) {
        Set<String> keys = new HashSet<>();
        for (int i = 0; i < campaign.getFlowerItems().size(); i++) { keys.add(CampaignDto.itemKey(campaign, campaign.getFlowerItems().get(i), i)); }
        return keys;
    }
    private static Set<String> paintKeys(Campaign campaign) {
        Set<String> keys = itemKeys(campaign);
        if (AdventFlowerRules.matches(campaign)) {
            keys.add(AdventFlowerRules.MASS_BONUS_KEY);
        }
        return keys;
    }
    private static int earnedCredits(Campaign campaign, CampaignFlowerEntry entry) {
        if (!entry.isCompleted()) { return 0; }
        boolean advent = AdventFlowerRules.matches(campaign);
        for (int i = 0; i < campaign.getFlowerItems().size(); i++) {
            SpiritualFlowerItem item = campaign.getFlowerItems().get(i);
            if (CampaignDto.itemKey(campaign, item, i).equals(entry.getItemKey())) {
                return advent && AdventFlowerRules.isMass(item.getName()) ? 2 : 1;
            }
        }
        return 0;
    }
    private List<CampaignFlowerEntry> allEntries(Campaign campaign, User student) {
        return entries.findByCampaignIdAndStudentIdAndDateBetween(campaign.getId(), student.getId(), campaign.getStartDate(), campaign.getEndDate());
    }
    private List<CampaignFlowerEntry> dayEntries(Campaign campaign, User student, String date) {
        return entries.findByCampaignIdAndStudentIdAndDateBetween(campaign.getId(), student.getId(), date, date);
    }
    private static List<CampaignFlowerEntry> paintOrder(List<CampaignFlowerEntry> values) {
        List<CampaignFlowerEntry> result = new ArrayList<>(values);
        result.sort(Comparator.comparing(CampaignFlowerEntry::getDate)
                .thenComparing(e -> !e.isCompleted()).thenComparing(CampaignFlowerEntry::getItemKey));
        return result;
    }
    private void reconcilePaint(Campaign campaign, List<CampaignFlowerEntry> values) {
        Set<String> keys = paintKeys(campaign);
        boolean advent = AdventFlowerRules.matches(campaign);
        long remaining = values.stream().mapToInt(e -> earnedCredits(campaign, e)).sum();
        for (CampaignFlowerEntry value : paintOrder(values)) {
            if (value.getPaintColor() == null || (advent && isPrayer(value))) { continue; }
            if (!keys.contains(value.getItemKey()) || !PALETTE.contains(value.getPaintColor()) || remaining-- <= 0) {
                value.setPaintColor(null); entries.save(value);
            }
        }
    }
    private CampaignFlowerDto.Garden gardenDto(Campaign campaign, User student) {
        CampaignFlowerDto.Garden dto = new CampaignFlowerDto.Garden(); dto.serverTime = System.currentTimeMillis(); dto.campaign = new CampaignDto(campaign, true);
        dto.entries.addAll(gardenEntries(campaign, allEntries(campaign, student)));
        return dto;
    }

    static List<CampaignFlowerDto.Entry> gardenEntries(Campaign campaign, List<CampaignFlowerEntry> entries) {
        Set<String> keys = paintKeys(campaign);
        List<CampaignFlowerEntry> values = paintOrder(entries);
        List<CampaignFlowerDto.Entry> result = new ArrayList<>();
        boolean advent = AdventFlowerRules.matches(campaign);
        String lastPracticeDate = AdventFlowerRules.lastPracticeDate(campaign);
        Map<String, CampaignFlowerEntry> prayers = new LinkedHashMap<>();
        Map<String, Integer> credit = new HashMap<>();
        for (CampaignFlowerEntry value : values) {
            credit.put(value.getDate(), credit.getOrDefault(value.getDate(), 0) + earnedCredits(campaign, value));
        }
        // Ignore retired items and cap display after an administrator removes a practice.
        for (CampaignFlowerEntry value : values) {
            if (advent && isPrayer(value) && value.getPrayerText() != null
                    && value.getDate().compareTo(lastPracticeDate) <= 0) {
                String sunday = LocalDate.parse(value.getDate()).with(TemporalAdjusters.previousOrSame(DayOfWeek.SUNDAY)).toString();
                prayers.putIfAbsent(sunday, value);
            }
            if (!keys.contains(value.getItemKey())) { continue; }
            CampaignFlowerDto.Entry entry = entryDto(value); int remaining = credit.getOrDefault(value.getDate(), 0);
            if (entry.paintColor != null && PALETTE.contains(entry.paintColor) && remaining > 0) { credit.put(value.getDate(), remaining - 1); }
            else { entry.paintColor = null; }
            result.add(entry);
        }
        prayers.forEach((sunday, prayer) -> result.add(prayerDto(prayer, sunday)));
        return result;
    }

    private CampaignFlowerAccess access(String token, boolean write) {
        if (!StudentMarkShareSupport.validToken(token)) { throw new InvalidStudentQrException(); }
        String hash = StudentMarkShareSupport.hashToken(token);
        CampaignFlowerAccess access = write ? accessRepository.lockByTokenHash(hash) : accessRepository.findByTokenHash(hash);
        if (access == null) { throw new InvalidStudentQrException(); }
        requireParticipant(access.getStudent()); return access;
    }
    // Participation follows the code in the student directory, independent of account roles.
    private static void requireParticipant(User student) {
        if (student == null || student.getUsername() == null || student.getUsername().trim().isEmpty() ||
                !student.isEnabled() || !student.isAccountNonLocked() || !student.isAccountNonExpired()) { throw new InvalidStudentQrException(); }
    }
    private Campaign campaign(Long id) {
        Campaign value = id == null || id < 1 ? null : campaigns.findOne(id);
        if (value == null) { throw new CampaignService.CampaignNotFoundException(); } return value;
    }
    private CampaignFlowerDto.Student profile(User student) {
        CampaignFlowerDto.Student dto = new CampaignFlowerDto.Student(); dto.studentCode = student.getUsername();
        Person person = student.getPerson();
        dto.saintName = person == null ? "" : clean(person.getPatron());
        dto.fullName = person == null ? student.getUsername() : (clean(person.getLastName()) + " " + clean(person.getFirstName())).trim();
        if (dto.fullName.isEmpty()) { dto.fullName = person == null ? student.getUsername() : clean(person.getDisplayName()); }
        Set<Long> ids = new TreeSet<>(student.getEnrollmentClassIds());
        Long primaryClassId = person == null || person.getEnrollmentClassId() == null ? null : person.getEnrollmentClassId().longValue();
        if (primaryClassId != null && primaryClassId > 0) { ids.add(primaryClassId); }
        for (Long id : ids) {
            EnrolmentClass enrollment = classes.findOne(id);
            if (enrollment != null && (enrollment.getSchoolId() == null || enrollment.getSchoolId() == 2)) {
                String name = clean(enrollment.getName());
                dto.classes.add(name);
                if (id.equals(primaryClassId)) { dto.primaryClassName = name; }
            }
        }
        return dto;
    }
    private static String clean(String value) { return value == null ? "" : value.trim(); }
    private static CampaignFlowerDto.Entry entryDto(CampaignFlowerEntry value) {
        CampaignFlowerDto.Entry dto = new CampaignFlowerDto.Entry();
        dto.date = value.getDate(); dto.itemKey = value.getItemKey(); dto.completed = value.isCompleted(); dto.paintColor = value.getPaintColor();
        dto.prayerText = value.getPrayerText(); return dto;
    }
    @ResponseStatus(value = HttpStatus.NOT_FOUND, reason = "Mã QR học sinh không hợp lệ hoặc tài khoản đã ngừng hoạt động.")
    public static class InvalidStudentQrException extends RuntimeException { }
}
