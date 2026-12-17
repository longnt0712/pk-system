package com.globits.richy.repository;

import java.util.*;
import javax.persistence.*;
import com.globits.security.domain.Role;
import org.springframework.stereotype.Repository;

/** Scalar, bounded reads: never hydrate User or its eager roles/groups per garden. */
@Repository
public class CampaignFieldRepository {
    @PersistenceContext private EntityManager entityManager;
    private static final String MANAGERS = "'ROLE_ADMIN','ROLE_STUDENT_MANAGEMENT','"
            + String.join("','", Role.educationManagementRoleNames()) + "'";
    private static final String IDENTITY = "u.id as participant_id, p.patron as saint_name, p.last_name as last_name,"
            + " p.first_name as first_name, p.display_name as display_name";
    private static final String PARTICIPANTS = " from tbl_user u left join tbl_person p on p.user_id=u.id";
    private static String role(String names) {
        return "exists (select 1 from tbl_user_role ur join tbl_role r on r.id=ur.role_id where ur.user_id=u.id and r.role_name in (" + names + "))";
    }
    private static String membership(String school) {
        return "exists (select 1 from tbl_enrolment_class c where c.school_id=" + school
                + " and (c.id=p.class_id or exists (select 1 from tbl_user_enrolment_class uc where uc.user_id=u.id and uc.enrolment_class_id=c.id)))";
    }
    private static String scope(boolean managers) {
        // Unassigned TNTT students/managers remain visible; IELTS-only membership is excluded.
        String school = "(" + membership("2") + " or (not " + membership("1") + " and not " + role("'ROLE_VIEWER'") + "))";
        String roles = managers ? "(" + role("'ROLE_STUDENT'") + " or " + role(MANAGERS) + ")"
                : "(" + role("'ROLE_STUDENT'") + " and not " + role(MANAGERS) + ")";
        return "u.active=1 and u.account_non_locked=1 and u.account_non_expired=1 and " + school + " and " + roles;
    }

    public boolean containsParticipant(Long id) {
        return !entityManager.createNativeQuery("select u.id" + PARTICIPANTS
                + " where u.id=:id and " + scope(true)).setParameter("id", id).getResultList().isEmpty();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> weeklyParticipants(Long campaignId, List<String> keys, String prayerKey, String start, String end,
            List<Long> classIds, String search, Long afterId, int limit) {
        return weeklyParticipantsQuery(campaignId, keys, prayerKey, start, end, classIds, search, afterId, limit).getResultList();
    }

    public long countWeeklyParticipants(Long campaignId, List<String> keys, String prayerKey, String start, String end,
            List<Long> classIds, String search) {
        Query query = weeklyParticipantsQuery(campaignId, keys, prayerKey, start, end, classIds, search, null, 0);
        return ((Number) query.getSingleResult()).longValue();
    }

    private Query weeklyParticipantsQuery(Long campaignId, List<String> keys, String prayerKey, String start, String end,
            List<Long> classIds, String search, Long afterId, int limit) {
        String projection = limit == 0 ? "count(*)" : "top " + limit + " " + IDENTITY;
        String sql = "select " + projection + PARTICIPANTS + " where " + scope(true) + filters(classIds, search)
                + weeklyParticipation(keys, prayerKey);
        if (afterId != null) { sql += " and u.id>:afterId"; }
        if (limit > 0) { sql += " order by u.id asc"; }
        Query query = weeklyQuery(sql, campaignId, keys, prayerKey, start, end);
        bindFilters(query, classIds, search);
        if (afterId != null) { query.setParameter("afterId", afterId); }
        return query;
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> weeklyParticipationByClass(Long campaignId, List<String> keys, String prayerKey, String start, String end) {
        String sql = "select c.id as class_id, count(distinct u.id) as participants"
                + weeklyClassParticipation(keys, prayerKey) + " group by c.id";
        return weeklyQuery(sql, campaignId, keys, prayerKey, start, end).getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> weeklyParticipantsByClass(Long campaignId, List<String> keys, String prayerKey, String start, String end) {
        String sql = "select distinct " + IDENTITY + ", c.id as class_id" + weeklyClassParticipation(keys, prayerKey);
        return weeklyQuery(sql, campaignId, keys, prayerKey, start, end).getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Number> weeklyStudentIds(Long campaignId, List<String> keys, String prayerKey, String start, String end) {
        String sql = "select distinct u.id as student_id" + PARTICIPANTS + " where " + scope(false)
                + weeklyParticipation(keys, prayerKey);
        return weeklyQuery(sql, campaignId, keys, prayerKey, start, end).getResultList();
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> studentClassMemberships() {
        return entityManager.createNativeQuery("select distinct " + IDENTITY + ", c.id as class_id"
                + participantsWithClasses() + " where " + scope(false)
                + " order by participant_id, last_name, first_name, display_name, saint_name").getResultList();
    }

    private static String participantsWithClasses() {
        return PARTICIPANTS
                + " left join tbl_enrolment_class c on c.school_id=2 and (c.id=p.class_id"
                + " or exists (select 1 from tbl_user_enrolment_class uc where uc.user_id=u.id and uc.enrolment_class_id=c.id))";
    }

    private static String weeklyClassParticipation(List<String> keys, String prayerKey) {
        return participantsWithClasses() + " where " + scope(true) + weeklyParticipation(keys, prayerKey);
    }

    private static String weeklyParticipation(List<String> keys, String prayerKey) {
        String practice = keys.isEmpty() ? "1=0" : "(e.completed=1 and e.item_key in (" + parameters("key", keys.size()) + "))";
        // A cleared legacy prayer takes precedence over any later duplicate in the same week.
        String prayer = prayerKey == null ? "" : " or (e.item_key=:prayer and ltrim(rtrim(e.prayer_text))<>''"
                + " and e.entry_date=(select min(pw.entry_date) from tbl_campaign_flower_entry pw"
                + " where pw.campaign_id=e.campaign_id and pw.student_id=e.student_id and pw.item_key=:prayer"
                + " and pw.entry_date between :start and :end and pw.prayer_text is not null))";
        return " and exists (select 1 from tbl_campaign_flower_entry e where e.student_id=u.id"
                + " and e.campaign_id=:campaign and e.entry_date between :start and :end and (" + practice + prayer + "))";
    }

    private Query weeklyQuery(String sql, Long campaignId, List<String> keys, String prayerKey, String start, String end) {
        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("campaign", campaignId).setParameter("start", start).setParameter("end", end);
        bindParameters(query, "key", keys);
        if (prayerKey != null) { query.setParameter("prayer", prayerKey); }
        return query;
    }

    private static String filters(List<Long> classIds, String search) {
        String sql = "";
        if (!classIds.isEmpty()) {
            String selected = parameters("classId", classIds.size());
            sql = " and (p.class_id in (" + selected + ") or exists (select 1 from tbl_user_enrolment_class uc"
                    + " where uc.user_id=u.id and uc.enrolment_class_id in (" + selected + ")))";
        }
        if (!search.isEmpty()) {
            sql += " and (coalesce(p.patron,'')+' '+coalesce(p.last_name,'')+' '+coalesce(p.first_name,'')+' '+coalesce(p.display_name,''))"
                    + " collate Latin1_General_CI_AI like :search escape '\\'";
        }
        return sql;
    }

    private static void bindFilters(Query query, List<Long> classIds, String search) {
        bindParameters(query, "classId", classIds);
        if (!search.isEmpty()) { query.setParameter("search","%" + search.replace("\\","\\\\").replace("%","\\%").replace("_","\\_").replace("[","\\[") + "%"); }
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> page(Long campaignId, List<String> keys, String start, String end, List<Long> classIds,
            String search, Long afterCount, Long afterId, int limit, boolean managers, boolean unassigned, boolean byId) {
        String sql = "select top " + limit + " " + IDENTITY + ", coalesce(scores.earned,0) as earned" + PARTICIPANTS
                + " left join (select student_id,count(*) as earned from tbl_campaign_flower_entry"
                + " where campaign_id=:campaign and entry_date between :start and :end and completed=1"
                + " and item_key in (" + parameters("key", keys.size()) + ") group by student_id) scores on scores.student_id=u.id"
                + " where " + scope(managers);
        if (unassigned) { sql += " and not " + membership("2"); }
        sql += filters(classIds, search);
        if (afterId != null) {
            sql += byId ? " and u.id>:afterId" : " and (coalesce(scores.earned,0)<:afterCount or (coalesce(scores.earned,0)=:afterCount and u.id>:afterId))";
        }
        sql += byId ? " order by u.id asc" : " order by coalesce(scores.earned,0) desc,u.id asc";
        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("campaign",campaignId).setParameter("start",start).setParameter("end",end);
        bindParameters(query, "key", keys);
        bindFilters(query, classIds, search);
        if (afterId != null) { if (!byId) { query.setParameter("afterCount",afterCount); } query.setParameter("afterId",afterId); }
        return query.getResultList();
    }

    private static String parameters(String prefix, int count) {
        StringJoiner params = new StringJoiner(",");
        for (int i = 0; i < count; i++) { params.add(":" + prefix + i); }
        return params.toString();
    }

    private static void bindParameters(Query query, String prefix, List<?> values) {
        for (int i = 0; i < values.size(); i++) { query.setParameter(prefix + i, values.get(i)); }
    }

    @SuppressWarnings("unchecked")
    public List<Object[]> classes() {
        return entityManager.createNativeQuery("select c.id as class_id,cast(c.name as nvarchar(200)) as class_name,"
                + " p.id as parent_class_id,cast(c.code as nvarchar(200)) as class_code,c.school_id as school_id"
                + " from tbl_enrolment_class c left join tbl_enrolment_class p on p.id=c.parent_id and p.school_id=2"
                + " where c.school_id=2").getResultList();
    }
    @SuppressWarnings("unchecked")
    public List<Object[]> participantClasses(List<Long> ids) {
        // One batched read handles both legacy primary classes and multiple class membership.
        StringBuilder params=new StringBuilder();
        for (int i=0;i<ids.size();i++) { if(i>0){params.append(',');} params.append(":id").append(i); }
        Query query=entityManager.createNativeQuery("select distinct u.id as participant_id,c.id as class_id,cast(c.name as nvarchar(200)) as class_name"
                + ", case when c.id=p.class_id then 1 else 0 end as is_primary_class, c.school_id as class_school_id"
                + " from tbl_user u left join tbl_person p on p.user_id=u.id join tbl_enrolment_class c on"
                + " (c.id=p.class_id or exists (select 1 from tbl_user_enrolment_class uc where uc.user_id=u.id and uc.enrolment_class_id=c.id))"
                + " where (c.school_id=2 or (c.school_id is null and c.id=p.class_id)) and u.id in (" + params + ")");
        for(int i=0;i<ids.size();i++){query.setParameter("id"+i,ids.get(i));}
        return query.getResultList();
    }
}
