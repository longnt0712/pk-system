package com.globits.richy.service.impl;

import java.time.*;
import java.text.Collator;
import java.text.Normalizer;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.annotation.Secured;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.ResponseStatus;
import com.globits.richy.domain.*;
import com.globits.richy.dto.*;
import com.globits.richy.repository.*;

@Service
@Transactional(readOnly=true)
public class CampaignFieldService {
    private Clock clock=Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));
    @Autowired private CampaignRepository campaigns;
    @Autowired private CampaignFieldRepository field;
    @Autowired private CampaignFlowerEntryRepository entries;

    public CampaignFieldDto students(Long id, Long classId, String search, String cursor, int size) {
        return read(id,classId,search,cursor,size,false,false,false);
    }
    @Secured({"ROLE_ADMIN","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT"})
    public CampaignFieldDto managed(Long id, Long classId, String search, String cursor, int size) {
        return read(id,classId,search,cursor,size,true,false,false);
    }
    @Secured({"ROLE_ADMIN","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT"})
    public CampaignFieldDto.Sheet participantSheet(Long id, Long participantId, Integer week) {
        Campaign campaign = campaign(id);
        if (participantId == null || participantId < 1 || !field.containsParticipant(participantId)) {
            throw new ParticipantNotFoundException();
        }
        LocalDate today = LocalDate.now(clock);
        CampaignFlowerService.SheetWeek dates = new CampaignFlowerService.SheetWeek(campaign, week, today);
        CampaignFieldDto.Sheet sheet = new CampaignFieldDto.Sheet();
        fillSheetDates(sheet, dates);
        Set<String> validKeys = new HashSet<>(itemKeys(campaign));
        List<CampaignFlowerEntry> values = entries.findByCampaignIdAndStudentIdAndDateBetween(
                id, participantId, dates.first.toString(), dates.last.toString());
        sheet.checks = sheetChecks(values, validKeys);
        if (AdventFlowerRules.matches(campaign)) { sheet.prayerWritten = CampaignFlowerService.hasWeeklyPrayer(values); }
        return sheet;
    }

    @Secured({"ROLE_ADMIN","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT"})
    public CampaignFieldDto.SheetPage weeklySheets(Long id, Integer week, List<Long> classIds, String search, Long afterId, int size) {
        Campaign campaign = campaign(id);
        List<Long> selectedClasses = classIds == null ? Collections.emptyList() : new ArrayList<>(new LinkedHashSet<>(classIds));
        String text = validateFilters(id, selectedClasses, search, size);
        if (afterId != null && afterId < 1) { throw invalid(); }
        CampaignFlowerService.SheetWeek dates = new CampaignFlowerService.SheetWeek(campaign, week, LocalDate.now(clock));
        CampaignFieldDto.SheetPage dto = new CampaignFieldDto.SheetPage();
        fillSheetDates(dto, dates);
        boolean advent = AdventFlowerRules.matches(campaign);
        String prayerKey = advent ? AdventFlowerRules.PRAYER_KEY : null;
        List<String> keys = itemKeys(campaign);
        String start = dates.first.toString(), end = dates.last.toString();
        List<Object[]> rows = field.weeklyParticipants(id, keys, prayerKey, start, end, selectedClasses, text, afterId, size + 1);
        if (afterId == null) { dto.total = field.countWeeklyParticipants(id, keys, prayerKey, start, end, selectedClasses, text); }
        Map<Long, CampaignFieldDto.WeeklySheet> owners = new LinkedHashMap<>();
        for (Object[] row : rows.subList(0, Math.min(size, rows.size()))) {
            CampaignFieldDto.WeeklySheet sheet = new CampaignFieldDto.WeeklySheet();
            fillParticipant(sheet, row);
            owners.put(sheet.id, sheet);
            dto.sheets.add(sheet);
        }
        if (owners.isEmpty()) { return dto; }
        fillClasses(owners);
        Map<Long, List<CampaignFlowerEntry>> byStudent = entries.findByCampaignIdAndStudentIdInAndDateBetween(
                id, new ArrayList<>(owners.keySet()), start, end).stream()
                .collect(Collectors.groupingBy(CampaignFlowerEntry::getStudentId));
        Set<String> validKeys = new HashSet<>(keys);
        for (CampaignFieldDto.WeeklySheet sheet : dto.sheets) {
            List<CampaignFlowerEntry> values = byStudent.getOrDefault(sheet.id, Collections.emptyList());
            sheet.checks = sheetChecks(values, validKeys);
            if (advent) {
                sheet.prayerText = CampaignFlowerService.weeklyPrayerText(values);
                sheet.prayerWritten = sheet.prayerText != null;
            }
        }
        if (rows.size() > size) { dto.nextAfterId = dto.sheets.get(dto.sheets.size() - 1).id; }
        return dto;
    }

    @Secured({"ROLE_ADMIN","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT"})
    public CampaignFieldDto.SheetStatistics weeklyStatistics(Long id) {
        Campaign campaign = campaign(id);
        List<String> keys = itemKeys(campaign);
        String prayerKey = AdventFlowerRules.matches(campaign) ? AdventFlowerRules.PRAYER_KEY : null;
        LocalDate today = LocalDate.now(clock);
        int weekCount = new CampaignFlowerService.SheetWeek(campaign, 0, today).count;
        CampaignFieldDto.SheetStatistics result = new CampaignFieldDto.SheetStatistics();
        for (CampaignFieldDto.ClassOption option : classOptions()) {
            result.classes.add(new CampaignFieldDto.ClassParticipation(option.id, option.name));
        }
        CampaignFieldDto.ClassParticipation unassigned = new CampaignFieldDto.ClassParticipation(0L, "Chưa xếp lớp");
        for (int week = 0; week < weekCount; week++) {
            CampaignFlowerService.SheetWeek dates = new CampaignFlowerService.SheetWeek(campaign, week, today);
            CampaignFieldDto.SheetWeek column = new CampaignFieldDto.SheetWeek();
            fillSheetDates(column, dates);
            result.weeks.add(column);

            Map<Long, Long> counts = new HashMap<>();
            for (Object[] row : field.weeklyParticipationByClass(id, keys, prayerKey, dates.first.toString(), dates.last.toString())) {
                counts.put(row[0] == null ? 0L : number(row[0]), number(row[1]));
            }
            for (CampaignFieldDto.ClassParticipation row : result.classes) {
                row.counts.add(counts.getOrDefault(row.id, 0L));
            }
            unassigned.counts.add(counts.getOrDefault(unassigned.id, 0L));
        }
        if (unassigned.counts.stream().anyMatch(count -> count > 0)) {
            result.classes.add(unassigned);
        }
        return result;
    }

    @Secured({"ROLE_ADMIN","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT"})
    public CampaignFieldDto.CampaignStatistics campaignStatistics(Long id) {
        Campaign campaign = campaign(id);
        List<String> keys = itemKeys(campaign);
        String prayerKey = AdventFlowerRules.matches(campaign) ? AdventFlowerRules.PRAYER_KEY : null;
        LocalDate today = LocalDate.now(clock);
        int weekCount = new CampaignFlowerService.SheetWeek(campaign, 0, today).count;
        Set<Long> completed = new HashSet<>();
        for (int week = 0; week < weekCount; week++) {
            CampaignFlowerService.SheetWeek dates = new CampaignFlowerService.SheetWeek(campaign, week, today);
            for (Number studentId : field.weeklyStudentIds(id, keys, prayerKey, dates.first.toString(), dates.last.toString())) {
                completed.add(studentId.longValue());
            }
        }

        CampaignFieldDto.CampaignStatistics result = new CampaignFieldDto.CampaignStatistics();
        result.startDate = campaign.getStartDate();
        result.endDate = AdventFlowerRules.lastPracticeDate(campaign);
        for (CampaignFieldDto.ClassOption option : classOptions()) {
            result.classes.add(new CampaignFieldDto.ClassProgress(option.id, option.name));
        }
        Map<Long, Set<Long>> membersByClass = new HashMap<>();
        Map<Long, CampaignFieldDto.Participant> completedIdentities = new HashMap<>();
        Set<Long> roster = new HashSet<>();
        Set<Long> assigned = new HashSet<>();
        for (Object[] row : field.studentClassMemberships()) {
            long studentId = number(row[0]);
            if (roster.add(studentId)) {
                boolean hasParticipated = completed.contains(studentId);
                result.totals.add(hasParticipated);
                if (hasParticipated) {
                    CampaignFieldDto.Participant participant = new CampaignFieldDto.Participant();
                    fillParticipant(participant, row);
                    completedIdentities.put(studentId, participant);
                }
            }
            if (row[5] != null) {
                assigned.add(studentId);
                membersByClass.computeIfAbsent(number(row[5]), ignored -> new HashSet<>()).add(studentId);
            }
        }
        roster.removeAll(assigned);
        if (!roster.isEmpty()) {
            CampaignFieldDto.ClassProgress unassigned = new CampaignFieldDto.ClassProgress(0L, "Chưa xếp lớp");
            membersByClass.put(unassigned.id, roster);
            result.classes.add(unassigned);
        }
        Comparator<CampaignFieldDto.Participant> byName = participantNameOrder();
        for (CampaignFieldDto.ClassProgress progress : result.classes) {
            for (Long studentId : membersByClass.getOrDefault(progress.id, Collections.emptySet())) {
                CampaignFieldDto.Participant participant = completedIdentities.get(studentId);
                progress.add(participant != null);
                if (participant != null) { progress.participants.add(participant); }
            }
            progress.participants.sort(byName);
        }
        return result;
    }

    @Secured({"ROLE_ADMIN","ROLE_EDUCATION_MANAGEMENT","ROLE_STUDENT_MANAGEMENT"})
    public CampaignFieldDto.WeeklyClassParticipants weeklyClassParticipants(Long id, Integer week) {
        Campaign campaign = campaign(id);
        CampaignFlowerService.SheetWeek dates = new CampaignFlowerService.SheetWeek(campaign, week, LocalDate.now(clock));
        CampaignFieldDto.WeeklyClassParticipants result = new CampaignFieldDto.WeeklyClassParticipants();
        fillSheetDates(result, dates);

        Map<Long, CampaignFieldDto.ClassParticipants> byClass = new LinkedHashMap<>();
        for (CampaignFieldDto.ClassOption option : classOptions()) {
            byClass.put(option.id, new CampaignFieldDto.ClassParticipants(option.id, option.name));
        }
        CampaignFieldDto.ClassParticipants unassigned = new CampaignFieldDto.ClassParticipants(0L, "Chưa xếp lớp");
        String prayerKey = AdventFlowerRules.matches(campaign) ? AdventFlowerRules.PRAYER_KEY : null;
        for (Object[] row : field.weeklyParticipantsByClass(id, itemKeys(campaign), prayerKey, dates.first.toString(), dates.last.toString())) {
            CampaignFieldDto.ClassParticipants members = row[5] == null ? unassigned : byClass.get(number(row[5]));
            if (members == null) { continue; }
            CampaignFieldDto.Participant participant = new CampaignFieldDto.Participant();
            fillParticipant(participant, row);
            members.participants.add(participant);
        }
        if (!unassigned.participants.isEmpty()) { byClass.put(unassigned.id, unassigned); }
        Comparator<CampaignFieldDto.Participant> byName = participantNameOrder();
        for (CampaignFieldDto.ClassParticipants members : byClass.values()) {
            members.participants.sort(byName);
            Set<Long> participantIds = new HashSet<>();
            members.participants.removeIf(participant -> !participantIds.add(participant.id));
            result.classes.add(members);
        }
        return result;
    }

    private static Comparator<CampaignFieldDto.Participant> participantNameOrder() {
        Collator vietnamese = Collator.getInstance(new Locale("vi", "VN"));
        return Comparator.comparing((CampaignFieldDto.Participant participant) -> participant.fullName, vietnamese)
                .thenComparing(participant -> participant.id)
                .thenComparing(participant -> participant.saintName);
    }

    private static void fillSheetDates(CampaignFieldDto.SheetWeek sheet, CampaignFlowerService.SheetWeek dates) {
        sheet.week = dates.index;
        sheet.weekCount = dates.count;
        for (LocalDate day = dates.first; !day.isAfter(dates.last); day = day.plusDays(1)) {
            sheet.dates.add(day.toString());
        }
    }
    private static List<CampaignFieldDto.Check> sheetChecks(List<CampaignFlowerEntry> values, Set<String> validKeys) {
        List<CampaignFieldDto.Check> checks = new ArrayList<>();
        for (CampaignFlowerEntry entry : values) {
            if (!entry.isCompleted() || !validKeys.contains(entry.getItemKey())) { continue; }
            CampaignFieldDto.Check check = new CampaignFieldDto.Check();
            check.date = entry.getDate();
            check.itemKey = entry.getItemKey();
            checks.add(check);
        }
        return checks;
    }
    @Secured({"ROLE_ADMIN"})
    public CampaignFieldDto exportGardens(Long id, Long classId, String cursor, int size) {
        if (classId == null || classId < 0) { throw invalid(); }
        return read(id,classId == 0 ? null : classId,"",cursor,size,true,classId == 0,true);
    }
    public List<CampaignFieldDto.ClassOption> classes(Long id) {
        campaign(id);
        return classOptions();
    }
    private List<CampaignFieldDto.ClassOption> classOptions() {
        List<CampaignFieldDto.ClassOption> result=new ArrayList<>();
        for(Object[] row:field.classes()) {
            CampaignFieldDto.ClassOption option=new CampaignFieldDto.ClassOption(); option.id=number(row[0]); option.name=clean(row[1]);
            option.parentId=row[2]==null ? null : number(row[2]); option.code=clean(row[3]); option.schoolId=((Number)row[4]).intValue();
            result.add(option);
        }
        result.sort(Comparator.comparing(o->o.name)); return result;
    }
    private Campaign campaign(Long id) {
        Campaign value=id==null || id<1 ? null : campaigns.findOne(id);
        if(value==null){throw new CampaignService.CampaignNotFoundException();}
        String name=Normalizer.normalize(clean(value.getName()),Normalizer.Form.NFD).replaceAll("\\p{M}","").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+"," ").trim();
        boolean rosary = name.equals("cung me em yeu men chua") && "2026-10-01".equals(value.getStartDate())
                && "2026-10-31".equals(value.getEndDate());
        if (!rosary && !AdventFlowerRules.matches(value)) {
            throw new CampaignService.InvalidCampaignException("Chiến dịch này chưa có cánh đồng hoa.");
        }
        return value;
    }
    private CampaignFieldDto read(Long id,Long classId,String search,String cursor,int size,boolean managers,boolean unassigned,boolean byId) {
        Campaign campaign=campaign(id);
        List<Long> classIds = classId == null ? Collections.emptyList() : Collections.singletonList(classId);
        String text=validateFilters(id, classIds, search, size);
        Long afterCount=null,afterId=null;
        if(cursor!=null && !cursor.isEmpty()) {
            if(!cursor.matches("[0-9]{1,10}:[1-9][0-9]{0,18}")){throw invalid();}
            try {String[] parts=cursor.split(":"); afterCount=Long.valueOf(parts[0]); afterId=Long.valueOf(parts[1]);} catch(NumberFormatException error){throw invalid();}
        }
        List<String> keys=itemKeys(campaign);
        CampaignFieldDto dto=new CampaignFieldDto(); dto.campaign=new CampaignDto(campaign,true); dto.serverTime=System.currentTimeMillis();
        if(keys.isEmpty()){return dto;}
        String end=LocalDate.now(clock).toString();
        String lastPracticeDate = AdventFlowerRules.lastPracticeDate(campaign);
        if (end.compareTo(lastPracticeDate) > 0) { end = lastPracticeDate; }
        List<Object[]> rows=field.page(id,keys,campaign.getStartDate(),end,classIds,text,afterCount,afterId,size+1,managers,unassigned,byId);
        dto.hasMore=rows.size()>size;
        Map<Long,CampaignFieldDto.Garden> owners=new LinkedHashMap<>();
        for(Object[] row:rows.subList(0,Math.min(size,rows.size()))) {
            CampaignFieldDto.Garden garden=new CampaignFieldDto.Garden(); fillParticipant(garden, row);
            garden.completedCount=number(row[5]); owners.put(garden.id,garden); dto.gardens.add(garden);
        }
        if(owners.isEmpty()){return dto;}
        List<Long> ids=new ArrayList<>(owners.keySet());
        fillClasses(owners);
        List<CampaignFlowerEntry> values=entries.findByCampaignIdAndStudentIdInAndDateBetween(id,ids,campaign.getStartDate(),end);
        Map<Long, List<CampaignFlowerEntry>> byStudent = values.stream().collect(Collectors.groupingBy(CampaignFlowerEntry::getStudentId));
        for (CampaignFieldDto.Garden garden : dto.gardens) {
            for (CampaignFlowerDto.Entry entry : CampaignFlowerService.gardenEntries(campaign, byStudent.getOrDefault(garden.id, Collections.emptyList()))) {
                if (entry.paintColor == null) { continue; }
                CampaignFieldDto.Color color = new CampaignFieldDto.Color();
                color.date = entry.date;
                color.itemKey = entry.itemKey;
                color.paintColor = entry.paintColor;
                garden.colors.add(color);
            }
        }
        if(dto.hasMore) {CampaignFieldDto.Garden last=dto.gardens.get(dto.gardens.size()-1); dto.nextCursor=last.completedCount+":"+last.id;}
        return dto;
    }
    private String validateFilters(Long id, List<Long> classIds, String search, int size) {
        String text = search == null ? "" : search.trim();
        if (size < 1 || size > 12 || text.length() > 100 || classIds.stream().anyMatch(classId -> classId == null || classId < 1)) { throw invalid(); }
        if (!classIds.isEmpty()) {
            Set<Long> available = classes(id).stream().map(c -> c.id).collect(Collectors.toSet());
            if (!available.containsAll(classIds)) { throw invalid(); }
        }
        return text;
    }
    private static void fillParticipant(CampaignFieldDto.Participant participant, Object[] row) {
        participant.id = number(row[0]);
        participant.saintName = clean(row[1]);
        participant.fullName = (clean(row[2]) + " " + clean(row[3])).trim();
        if (participant.fullName.isEmpty()) { participant.fullName = clean(row[4]); }
        if (participant.fullName.isEmpty()) { participant.fullName = "Vườn hoa chưa có tên"; }
    }
    private void fillClasses(Map<Long, ? extends CampaignFieldDto.Participant> owners) {
        for (Object[] row : field.participantClasses(new ArrayList<>(owners.keySet()))) {
            CampaignFieldDto.Participant participant = owners.get(number(row[0]));
            String name = clean(row[2]);
            if (participant == null || name.isEmpty()) { continue; }
            if (number(row[3]) == 1) { participant.primaryClassName = name; }
            if (row[4] != null && !participant.classes.contains(name)) { participant.classes.add(name); }
        }
        for (CampaignFieldDto.Participant participant : owners.values()) { Collections.sort(participant.classes); }
    }
    private static List<String> itemKeys(Campaign campaign) {
        List<String> keys = new ArrayList<>();
        for (int i = 0; i < campaign.getFlowerItems().size(); i++) {
            keys.add(CampaignDto.itemKey(campaign, campaign.getFlowerItems().get(i), i));
        }
        return keys;
    }
    @ResponseStatus(value = HttpStatus.NOT_FOUND, reason = "Không tìm thấy phiếu Hoa Thiêng.")
    public static class ParticipantNotFoundException extends RuntimeException { }
    private static CampaignService.InvalidCampaignException invalid(){return new CampaignService.InvalidCampaignException("Bộ lọc cánh đồng hoa không hợp lệ.");}
    private static String clean(Object value){return value==null ? "" : value.toString().trim();}
    private static long number(Object value){return ((Number)value).longValue();}
}
