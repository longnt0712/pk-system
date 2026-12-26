package com.globits.richy.attendance;

import java.text.Normalizer;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import javax.persistence.EntityManager;

import com.globits.security.domain.User;

/** The choir is a membership of a parish pupil, not a second catechism register. */
public final class ChoirAttendance {
    private final Set<Long> classes = new HashSet<>();
    private final Set<Long> choir = new HashSet<>();

    public static ChoirAttendance load(EntityManager manager, Integer schoolId) {
        ChoirAttendance result = new ChoirAttendance();
        if (!Integer.valueOf(2).equals(schoolId)) return result;
        List<Object[]> rows = manager.createQuery(
                "select c.id, c.name, c.parent.id from EnrolmentClass c where c.schoolId = 2", Object[].class)
                .getResultList();
        for (Object[] row : rows) {
            Long id = (Long) row[0];
            result.classes.add(id);
            String name = Normalizer.normalize(String.valueOf(row[1]), Normalizer.Form.NFD)
                    .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).replace('đ', 'd').trim();
            if (name.matches("(.*\\s)?ca\\s*doan(\\s.*)?")) result.choir.add(id);
        }
        boolean changed;
        do {
            changed = false;
            for (Object[] row : rows) {
                if (result.choir.contains(row[2])) changed |= result.choir.add((Long) row[0]);
            }
        } while (changed);
        return result;
    }

    public boolean enabled() { return !choir.isEmpty(); }
    public Set<Long> ids() { return choir; }
    public boolean isChoir(Long id) { return choir.contains(id); }

    public static Long primary(User user) {
        Integer id = user == null || user.getPerson() == null ? null : user.getPerson().getEnrollmentClassId();
        return id == null ? null : id.longValue();
    }

    public boolean member(User user) {
        if (isChoir(primary(user))) return true;
        if (user != null && user.getEnrollmentClassIds() != null) {
            for (Long id : user.getEnrollmentClassIds()) if (isChoir(id)) return true;
        }
        return false;
    }

    public Long register(User user, Long selected) {
        Long primary = primary(user);
        return isChoir(selected) && classes.contains(primary) && !isChoir(primary) ? primary : selected;
    }
}
