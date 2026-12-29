package com.globits.richy.attendance;

import java.text.Normalizer;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.persistence.EntityManager;

import com.globits.security.domain.User;

/** Parish teams share their root class register. Choir also shares the pupil's catechism register. */
public final class ChoirAttendance {
    private final Set<Long> classes = new HashSet<>();
    private final Set<Long> choir = new HashSet<>();
    private final Map<Long, Long> parents = new HashMap<>();
    private final Map<Long, Set<Long>> branches = new HashMap<>();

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
        for (Object[] row : rows) {
            Long parent = (Long) row[2];
            if (result.classes.contains(parent)) result.parents.put((Long) row[0], parent);
        }
        for (Long id : result.classes) {
            Set<Long> visited = new HashSet<>();
            for (Long node = id; node != null && visited.add(node); node = result.parents.get(node)) {
                result.branches.computeIfAbsent(node, k -> new LinkedHashSet<>()).add(id);
                if (result.choir.contains(node)) result.choir.add(id);
            }
        }
        return result;
    }

    public Set<Long> branch(Long id) {
        return branches.getOrDefault(id, Collections.singleton(id));
    }

    public Long root(Long id) {
        Long current = id;
        for (int steps = 0; parents.containsKey(current); steps++) {
            if (steps >= parents.size()) return id; // Ignore malformed cycles.
            current = parents.get(current);
        }
        return current;
    }

    public boolean hasTeams() { return !parents.isEmpty(); }
    public Set<Long> aliases() {
        Set<Long> ids = new HashSet<>(parents.keySet());
        ids.addAll(choir);
        return ids;
    }
    public boolean inTree(Long id) { return id != null && (parents.containsKey(id) || branch(id).size() > 1); }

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
        return registerId(primary(user), selected);
    }

    public Long registerId(Long primary, Long selected) {
        if (selected == null || (isChoir(selected) && classes.contains(primary) && !isChoir(primary))) {
            return root(primary);
        }
        return root(selected);
    }
}
