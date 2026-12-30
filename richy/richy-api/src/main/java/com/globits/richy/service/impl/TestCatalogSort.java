package com.globits.richy.service.impl;

import java.math.BigInteger;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.persistence.Query;
import javax.persistence.TypedQuery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

/** Shared sorting for test cards and the Daily Listening editor. Queries use the alias s. */
final class TestCatalogSort {
	private static final Pattern TEST_TITLE_PART = Pattern.compile("([0-9]+)|[^0-9]+");
	private final String sort;
	private final boolean descending;
	private final boolean byName;

	TestCatalogSort(String sort) {
		this.sort = sort;
		descending = "NAME_DESC".equals(sort);
		byName = descending || "NAME_ASC".equals(sort);
	}

	String projection() {
		return byName ? "select s.id, s.title" : "select count(s.id)";
	}

	String orderBy(String fallback) {
		if (byName) { return " and s.id in :pageTestIds "; }
		if ("CREATED_ASC".equals(sort)) { return " order by s.createDate ASC, s.id ASC "; }
		if ("CREATED_DESC".equals(sort)) { return " order by s.createDate DESC, s.id DESC "; }
		if ("MODIFIED_ASC".equals(sort) || "MODIFIED_DESC".equals(sort)) {
			return " order by coalesce(s.modifyDate, s.createDate) " + ("MODIFIED_ASC".equals(sort) ? "ASC" : "DESC") + ", s.id DESC ";
		}
		return fallback;
	}

	<T> Page<T> page(TypedQuery<T> query, Query matches, Pageable pageable, Function<T, Long> id) {
		if (!byName) {
			query.setFirstResult(pageable.getOffset());
			query.setMaxResults(pageable.getPageSize());
			return new PageImpl<>(query.getResultList(), pageable, (Long) matches.getSingleResult());
		}
		@SuppressWarnings("unchecked")
		List<Object[]> titles = matches.getResultList();
		int total = titles.size();
		long offset = (long) pageable.getPageNumber() * pageable.getPageSize();
		if (offset >= total) { return new PageImpl<>(Collections.emptyList(), pageable, total); }

		// Sort only IDs and titles before selecting the cards for this page.
		titles.sort((left, right) -> {
			int byName = compareTestTitles((String) left[1], (String) right[1]);
			return byName == 0 ? Long.compare((Long) left[0], (Long) right[0]) : (descending ? -byName : byName);
		});
		Map<Long, Integer> pageOrder = new HashMap<>();
		for (int i = (int) offset, end = (int) Math.min(total, offset + pageable.getPageSize()); i < end; i++) {
			pageOrder.put((Long) titles.get(i)[0], i);
		}
		List<T> cards = query.setParameter("pageTestIds", pageOrder.keySet()).getResultList();
		cards.sort(Comparator.comparingInt(card -> pageOrder.get(id.apply(card))));
		return new PageImpl<>(cards, pageable, total);
	}

	private static int compareTestTitles(String left, String right) {
		Matcher a = TEST_TITLE_PART.matcher(left == null ? "" : left.trim());
		Matcher b = TEST_TITLE_PART.matcher(right == null ? "" : right.trim());
		while (a.find()) {
			if (!b.find()) { return 1; }
			boolean aNumber = a.group(1) != null, bNumber = b.group(1) != null;
			int comparison;
			if (aNumber != bNumber) { comparison = aNumber ? -1 : 1; }
			else if (aNumber) { comparison = new BigInteger(a.group()).compareTo(new BigInteger(b.group())); }
			else { comparison = a.group().compareToIgnoreCase(b.group()); }
			if (comparison != 0) { return comparison; }
		}
		return b.find() ? -1 : 0;
	}
}
