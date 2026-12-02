package com.globits.richy.service.impl;

import java.time.*;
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
        sheet.week = dates.index;
        sheet.weekCount = dates.count;
        for (LocalDate day = dates.first; !day.isAfter(dates.last); day = day.plusDays(1)) {
            sheet.dates.add(day.toString());
        }
        Set<String> validKeys = new HashSet<>(itemKeys(campaign));
        List<CampaignFlowerEntry> values = entries.findByCampaignIdAndStudentIdAndDateBetween(
                id, participantId, dates.first.toString(), dates.last.toString());
        for (CampaignFlowerEntry entry : values) {
            if (!entry.isCompleted() || !validKeys.contains(entry.getItemKey())) { continue; }
            CampaignFieldDto.Check check = new CampaignFieldDto.Check();
            check.date = entry.getDate();
            check.itemKey = entry.getItemKey();
            sheet.checks.add(check);
        }
        if (AdventFlowerRules.matches(campaign)) { sheet.prayerWritten = CampaignFlowerService.hasWeeklyPrayer(values); }
        return sheet;
    }
    @Secured({"ROLE_ADMIN"})
    public CampaignFieldDto exportGardens(Long id, Long classId, String cursor, int size) {
        if (classId == null || classId < 0) { throw invalid(); }
        return read(id,classId == 0 ? null : classId,"",cursor,size,true,classId == 0,true);
    }
    public List<CampaignFieldDto.ClassOption> classes(Long id) {
        campaign(id);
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
        Campaign campaign=campaign(id); String text=search==null ? "" : search.trim();
        if(size<1 || size>12 || text.length()>100 || (classId!=null && classId<1)) { throw invalid(); }
        if(classId!=null && classes(id).stream().noneMatch(c->c.id.equals(classId))) { throw invalid(); }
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
        List<Object[]> rows=field.page(id,keys,campaign.getStartDate(),end,classId,text,afterCount,afterId,size+1,managers,unassigned,byId);
        dto.hasMore=rows.size()>size;
        Map<Long,CampaignFieldDto.Garden> owners=new LinkedHashMap<>();
        for(Object[] row:rows.subList(0,Math.min(size,rows.size()))) {
            CampaignFieldDto.Garden garden=new CampaignFieldDto.Garden(); garden.id=number(row[0]); garden.saintName=clean(row[1]);
            garden.fullName=(clean(row[2])+" "+clean(row[3])).trim(); if(garden.fullName.isEmpty()){garden.fullName=clean(row[4]);}
            if(garden.fullName.isEmpty()){garden.fullName="Vườn hoa chưa có tên";}
            garden.completedCount=number(row[5]); owners.put(garden.id,garden); dto.gardens.add(garden);
        }
        if(owners.isEmpty()){return dto;}
        List<Long> ids=new ArrayList<>(owners.keySet());
        for(Object[] row:field.participantClasses(ids)) {
            CampaignFieldDto.Garden garden=owners.get(number(row[0])); String name=clean(row[2]);
            if(garden!=null && !name.isEmpty() && !garden.classes.contains(name)){garden.classes.add(name);}
        }
        for(CampaignFieldDto.Garden garden:dto.gardens){Collections.sort(garden.classes);}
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
