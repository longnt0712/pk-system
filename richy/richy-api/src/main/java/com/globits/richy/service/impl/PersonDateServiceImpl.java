package com.globits.richy.service.impl;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import com.globits.richy.attendance.ChoirAttendance;
import org.joda.time.format.DateTimeFormat;
import org.joda.time.format.DateTimeFormatter;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import javax.persistence.Query;

import org.joda.time.LocalDate;
import org.joda.time.LocalDateTime;
import org.joda.time.DateTime;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.globits.core.repository.PersonRepository;
import com.globits.core.service.impl.GenericServiceImpl;
import com.globits.richy.domain.BillProduct;
import com.globits.richy.domain.EnrolmentClass;
import com.globits.richy.domain.PersonDate;
import com.globits.richy.dto.PersonDateBulkCreateDto;
import com.globits.richy.dto.PersonDateClassReportDto;
import com.globits.richy.dto.PersonDateDto;
import com.globits.richy.repository.EnrolmentClassRepository;
import com.globits.richy.repository.PersonDateRepository;
import com.globits.richy.service.PersonDateService;
import com.globits.richy.service.AttendanceConfigService;
import com.globits.richy.dto.AttendanceConfigDto;
import com.globits.richy.attendance.AttendanceRules;
import com.globits.security.domain.User;
import com.globits.security.repository.UserRepository;

@Transactional
@Service
public class PersonDateServiceImpl extends GenericServiceImpl<PersonDate, Long> implements PersonDateService {
	// @Autowired
	// private BCryptPasswordEncoder bCryptPasswordEncoder;
	@Autowired
	private PersonRepository studentRepository;
	@Autowired
	private EnrolmentClassRepository enrolmentClassRepository;
	@Autowired
	private PersonDateRepository personDateRepository;
	@Autowired
	private UserRepository userRepository;
	@Autowired
	private AttendanceConfigService attendanceConfigService;
	
//	@Override
//	public Page<PersonDateDto> getPageObject(PersonDateDto searchDto, int pageIndex, int pageSize) {
//		if (pageIndex > 0)
//			pageIndex = pageIndex - 1;
//		else
//			pageIndex = 0;
//		Pageable pageable = new PageRequest(pageIndex, pageSize);
//
//		String textSearch = searchDto.getTextSearch();
//
//		String sql = "select new com.globits.richy.dto.PersonDateDto(s) from PersonDate s where (1=1)";
//		String sqlCount = "select count(s.id) from PersonDate s where (1=1)";
//		String whereClause = "";
//
//		if (textSearch != null && textSearch.length() > 0) {
//			whereClause += " and (s.name like :textSearch or s.code like :textSearch)";
//		}
//		
//		if (searchDto != null && searchDto.getStartDate() != null && searchDto.getEndDate() != null) {	
//			whereClause += " and (s.createDate >= :startDate and s.createDate < :endDate)";
//		}
//		
////		if(searchDto.getImportant() != null) {
////			whereClause += " and (s.important = :important)";
////		}
////		
//		if(searchDto.getUser() != null && searchDto.getUser().getPerson() != null && searchDto.getUser().getPerson().getEnrollmentClass() != null) {
//			whereClause += " and (s.user.person.enrollmentClass = :enrollmentClass)";
//		}
//		
//		sql += whereClause;
//		sqlCount += whereClause;
//		
//
//		Query q = manager.createQuery(sql, PersonDateDto.class);
//		Query qCount = manager.createQuery(sqlCount);
//
//		if (textSearch != null && textSearch.length() > 0) {
//			q.setParameter("textSearch", '%' + textSearch + '%');
//			qCount.setParameter("textSearch", '%' + textSearch + '%');
//		}
//		
//		if (searchDto != null && searchDto.getStartDate() != null && searchDto.getEndDate() != null) {
//			
//			LocalDateTime startDate = searchDto.getStartDate();
//			startDate = startDate.plusDays(1).withHourOfDay(0);
//			LocalDateTime endDate = searchDto.getEndDate();
//			endDate = endDate.plusDays(2).withHourOfDay(0);
//			
//			q.setParameter("startDate", startDate);
//			qCount.setParameter("startDate", startDate);
//			
//			q.setParameter("endDate", endDate);
//			qCount.setParameter("endDate", endDate);
//		}
//		
//		if(searchDto.getUser() != null && searchDto.getUser().getPerson() != null && searchDto.getUser().getPerson().getEnrollmentClass() != null) {
//			q.setParameter("enrollmentClass",searchDto.getUser().getPerson().getEnrollmentClass());
//			qCount.setParameter("enrollmentClass",searchDto.getUser().getPerson().getEnrollmentClass());
//		}
//		
////		if(searchDto.getImportant() != null) {
////			q.setParameter("important",searchDto.getImportant());
////			qCount.setParameter("important",searchDto.getImportant());
////		}
////		
////		if(searchDto.getCategory() != null) {
////			q.setParameter("category",searchDto.getCategory());
////			qCount.setParameter("category",searchDto.getCategory());
////		}
//
//		q.setFirstResult((pageIndex) * pageSize);
//		q.setMaxResults(pageSize);
//
//		Long numberResult = (Long) qCount.getSingleResult();
//
//		Page<PersonDateDto> page = new PageImpl<PersonDateDto>(q.getResultList(), pageable, numberResult);
//		return page;
//	}
	
	@Override
	public Page<PersonDateDto> getPageObject(
	        PersonDateDto searchDto,
	        int pageIndex,
	        int pageSize
	) {
	    if (pageIndex > 0) {
	        pageIndex = pageIndex - 1;
	    } else {
	        pageIndex = 0;
	    }

	    Pageable pageable = new PageRequest(
	            pageIndex,
	            pageSize
	    );

	    String textSearch = null;

	    if (searchDto != null) {
	        textSearch = searchDto.getTextSearch();
	    }

		Integer schoolId = searchDto == null ? null : searchDto.getSchoolId();
		ChoirAttendance choir = ChoirAttendance.load(manager, schoolId);
		Long selected = searchDto == null ? null : searchDto.getAttendanceClassId();
		Map<String, Object> params = new LinkedHashMap<>();
		String from = " from PersonDate s join s.user u left join u.person person ";
		if (searchDto != null && searchDto.getGroupId() != null) {
			from += "join u.groups g ";
			params.put("groupId", searchDto.getGroupId());
		}
		from += "where u.active = true";
		if (params.containsKey("groupId")) from += " and g.id = :groupId";
		if (schoolId != null) {
			from += " and (s.schoolId = :schoolId "
					+ "or (s.schoolId is null and ((:schoolId = 2 and (s.statusMass is not null or s.extraClass is not null)) "
					+ "or (:schoolId = 1 and s.statusMass is null and s.extraClass is null))))";
			params.put("schoolId", schoolId);
		}
		if (selected != null) {
			if (choir.isChoir(selected)) {
				// The primary class may itself be a team. Filter its root in registerPage.
				if (!choir.hasTeams()) {
					from += " and (s.attendanceClassId is null or s.attendanceClassId in (:choirIds)"
							+ " or s.attendanceClassId = cast(person.enrollmentClassId as long))";
					params.put("choirIds", choir.ids());
				}
			} else {
				Set<Long> family = choir.branch(choir.root(selected));
				from += " and (s.attendanceClassId in (:family) or s.attendanceClassId is null";
				params.put("family", family);
				if (choir.enabled()) {
					from += " or (s.attendanceClassId in (:choirIds) and cast(person.enrollmentClassId as long) in (:family))";
					params.put("choirIds", choir.ids());
				}
				from += ")";
			}
		}
		Integer membership = searchDto == null || searchDto.getUser() == null || searchDto.getUser().getPerson() == null
				? null : searchDto.getUser().getPerson().getEnrollmentClassId();
		if (choir.isChoir(selected) || choir.inTree(selected)) membership = selected.intValue();
		if (membership != null) {
			// A parent lists its whole subtree, a team only its own members.
			from += " and (cast(person.enrollmentClassId as long) in (:memberships) or exists "
					+ "(select m.id from User m join m.enrollmentClassIds classId where m.id = u.id and classId in (:memberships)))";
			params.put("memberships", choir.branch(membership.longValue()));
		}
		if (textSearch != null && !textSearch.trim().isEmpty()) {
			from += " and (lower(u.username) like :textSearch or lower(person.displayName) like :textSearch "
					+ "or lower(coalesce(person.patron,'')) like :textSearch or lower(person.firstName) like :textSearch "
					+ "or lower(person.lastName) like :textSearch or lower(concat(coalesce(person.patron,''), ' ', "
					+ "coalesce(person.lastName,''), ' ', coalesce(person.firstName,''))) like :textSearch)";
			params.put("textSearch", "%" + textSearch.trim().toLowerCase() + "%");
		}
		if (searchDto != null && searchDto.getStartDate() != null && searchDto.getEndDate() != null) {
			params.put("startDate", searchDto.getStartDate().plusDays(1).withHourOfDay(0));
			params.put("endDate", searchDto.getEndDate().plusDays(2).withHourOfDay(0));
			from += " and s.createDate >= :startDate and s.createDate < :endDate";
		}
		Set<Long> aliases = choir.aliases();
		String legacyFlag = aliases.isEmpty() ? "0"
				: "max(case when s.attendanceClassId in (:aliases) or s.attendanceClassId is null then 1 else 0 end)";
		Query count = manager.createQuery("select count(distinct s.id), " + legacyFlag + from);
		params.forEach(count::setParameter);
		if (!aliases.isEmpty()) count.setParameter("aliases", aliases);
		Object[] totals = (Object[]) count.getSingleResult();
		if (Integer.valueOf(1).equals(totals[1]) || (choir.isChoir(selected) && choir.hasTeams())) {
			// Group old registers before pagination so names and totals agree.
			Query keys = manager.createQuery("select distinct s.id, u.id, s.createDate, s.attendanceClassId, person.enrollmentClassId"
					+ from + " order by s.id");
			params.forEach(keys::setParameter);
			return registerPage(keys.getResultList(), choir, pageable, selected);
		}
		Query data = manager.createQuery("select s" + from + " order by s.id", PersonDate.class);
		params.forEach(data::setParameter);
		data.setFirstResult(pageIndex * pageSize).setMaxResults(pageSize);
		List<PersonDateDto> content = new ArrayList<>();
		for (Object row : data.getResultList()) {
			content.add(attendanceView(Collections.singletonList((PersonDate) row), choir));
		}
		return new PageImpl<>(content, pageable, (Long) totals[0]);
	}

	private Page<PersonDateDto> registerPage(List<Object[]> keys, ChoirAttendance choir, Pageable pageable, Long selected) {
		Map<String, List<Long>> groups = new LinkedHashMap<>();
		for (Object[] key : keys) {
			Long id = (Long) key[0], classId = (Long) key[3];
			LocalDateTime date = (LocalDateTime) key[2];
			Long primary = key[4] == null ? null : ((Number) key[4]).longValue();
			Long register = choir.registerId(primary, classId);
			if (choir.isChoir(selected) && classId != null && !choir.isChoir(classId)
					&& !register.equals(choir.root(primary))) continue;
			String group = date == null || register == null ? "row/" + id
					: key[1] + "/" + date.toLocalDate() + "/" + register;
			groups.computeIfAbsent(group, k -> new ArrayList<>()).add(id);
		}
		List<List<Long>> page = new ArrayList<>(groups.values());
		int start = (int) Math.min(pageable.getOffset(), page.size());
		page = page.subList(start, start + Math.min(pageable.getPageSize(), page.size() - start));
		List<Long> ids = new ArrayList<>();
		for (List<Long> group : page) ids.addAll(group);
		Map<Long, PersonDate> rows = new LinkedHashMap<>();
		for (int i = 0; i < ids.size(); i += 500) {
			for (PersonDate row : manager.createQuery("select s from PersonDate s join fetch s.user u left join fetch u.person "
					+ "where s.id in (:ids)", PersonDate.class)
					.setParameter("ids", ids.subList(i, Math.min(i + 500, ids.size()))).getResultList()) {
				rows.put(row.getId(), row);
			}
		}
		List<PersonDateDto> result = new ArrayList<>();
		for (List<Long> group : page) {
			List<PersonDate> records = new ArrayList<>();
			for (Long id : group) if (rows.containsKey(id)) records.add(rows.get(id));
			if (!records.isEmpty()) result.add(attendanceView(records, choir));
		}
		return new PageImpl<>(result, pageable, groups.size());
	}


	// Prefer the root row for edits, even when a legacy team row was created first.
	private PersonDate registerRow(List<PersonDate> records, ChoirAttendance choir) {
		PersonDate result = records.get(0);
		Long register = choir.register(result.getUser(), result.getAttendanceClassId());
		for (PersonDate row : records) {
			if (register != null && register.equals(row.getAttendanceClassId())) return row;
			if (choir.isChoir(result.getAttendanceClassId()) && !choir.isChoir(row.getAttendanceClassId())) result = row;
		}
		return result;
	}

	private PersonDateDto attendanceView(List<PersonDate> records, ChoirAttendance choir) {
		PersonDate main = registerRow(records, choir);
		PersonDateDto view = new PersonDateDto(main);
		if (main.getAttendanceClassId() != null) view.setAttendanceClassId(choir.register(main.getUser(), main.getAttendanceClassId()));
		view.setChoirMember(choir.member(main.getUser()));
		for (PersonDate row : records) {
			if (row == main) continue;
			if (!choir.isChoir(row.getAttendanceClassId()) && preferMark(row.getStatusClass(), view.getStatusClass())) {
				view.setStatusClass(row.getStatusClass());
				view.setTimeGoToClass(new PersonDateDto(row).getTimeGoToClass());
			}
			if (preferMark(row.getStatusMass(), view.getStatusMass())) {
				view.setStatusMass(row.getStatusMass());
				view.setTimeGoToChurch(new PersonDateDto(row).getTimeGoToChurch());
			}
			if (preferMark(row.getExtraClass(), view.getExtraClass())) {
				view.setExtraClass(row.getExtraClass());
				view.setTimeGoToExtraClass(new PersonDateDto(row).getTimeGoToExtraClass());
			}
		}
		return view;
	}

	private boolean preferMark(Integer candidate, Integer current) {
		return candidate != null && !Integer.valueOf(2).equals(candidate)
				&& (current == null || Integer.valueOf(2).equals(current));
	}

	private ChoirAttendance choirFor(PersonDate row, Integer schoolId) {
		User user = row.getUser();
		boolean hasClass = row.getAttendanceClassId() != null || ChoirAttendance.primary(user) != null
				|| (user != null && !user.getEnrollmentClassIds().isEmpty());
		return ChoirAttendance.load(manager, hasClass ? schoolId : null);
	}

	private List<PersonDate> sharedRows(List<PersonDate> matches, ChoirAttendance choir, Long register) {
		List<PersonDate> shared = new ArrayList<>();
		for (PersonDate row : matches) {
			if (java.util.Objects.equals(register, choir.register(row.getUser(), row.getAttendanceClassId()))) shared.add(row);
		}
		return shared;
	}

	@Override
	public PersonDateDto getObjectById(Long id) {
		PersonDate row = personDateRepository.getOne(id);
		Integer school = attendanceSchool(row);
		ChoirAttendance choir = choirFor(row, school);
		Long register = choir.register(row.getUser(), row.getAttendanceClassId());
		if (choir.inTree(register) && row.getUser() != null && row.getCreateDate() != null) {
			LocalDateTime start = row.getCreateDate().withTime(0, 0, 0, 0);
			List<PersonDate> shared = sharedRows(personDateRepository.findByUserIdsAndDateAndSchoolId(
					Collections.singletonList(row.getUser().getId()), start, start.plusDays(1), school), choir, register);
			if (!shared.isEmpty()) return attendanceView(shared, choir);
		}
		return new PersonDateDto(row);
	}

	private Integer attendanceSchool(PersonDate row) {
		if (row.getSchoolId() != null) return row.getSchoolId();
		return row.getStatusMass() != null || row.getExtraClass() != null ? 2 : 1;
	}

	@Override
	public PersonDateDto saveObject(PersonDateDto dto) {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		User modifiedUser = null;
		LocalDateTime currentDate = DateTime.now(AttendanceRules.TIME_ZONE).toLocalDateTime();
		String currentUserName = "Unknown User";
		if (authentication != null) {
			modifiedUser = (User) authentication.getPrincipal();
			currentUserName = modifiedUser.getUsername();
		}
		PersonDateDto ret = new PersonDateDto();
		
		if(dto == null) {
			return ret;
		}
		Integer targetSchoolId = dto.getSchoolId() == null ? Integer.valueOf(2) : dto.getSchoolId();
		Long targetAttendanceClassId = dto.getAttendanceClassId();
		if (!Integer.valueOf(1).equals(targetSchoolId) && !Integer.valueOf(2).equals(targetSchoolId)) {
			throw new IllegalArgumentException("SchoolId điểm danh không hợp lệ.");
		}
		
		PersonDate domain = null;

//		boolean saveForQR = false;
		if(dto.getId() != null) { // save bằng click
			domain = personDateRepository.getOne(dto.getId());
		}
		else if (dto.getUser() != null && dto.getUser().getUsername() != null) { // save bằng QR
			
			//chỉ tìm user trong ngày thôi
			LocalDate today = currentDate.toLocalDate();

	    	LocalDateTime startOfToday = today.toDateTimeAtStartOfDay().toLocalDateTime();
	    	LocalDateTime startOfTomorrow = today.plusDays(1).toDateTimeAtStartOfDay().toLocalDateTime();
	    	
			ChoirAttendance directory = ChoirAttendance.load(manager, targetSchoolId);
			if (directory.inTree(targetAttendanceClassId) || (directory.hasTeams() && targetAttendanceClassId == null)) {
				List<PersonDate> matches = personDateRepository.findForQrByUserDateAndSchool(
						dto.getUser().getUsername(), targetSchoolId, startOfToday, startOfTomorrow);
				if (!matches.isEmpty()) {
					User student = matches.get(0).getUser();
					Long register = directory.register(student, targetAttendanceClassId);
					if (register == null) register = directory.register(student, matches.get(0).getAttendanceClassId());
					List<PersonDate> shared = sharedRows(matches, directory, register);
					if (!shared.isEmpty()) domain = registerRow(shared, directory);
				}
			} else if (targetAttendanceClassId != null) {
				List<PersonDate> matches = personDateRepository.findForUserDateSchoolAndClass(
						dto.getUser().getUsername(), targetSchoolId, targetAttendanceClassId, startOfToday, startOfTomorrow);
				domain = matches.isEmpty() ? null : matches.get(0);
			} else {
				domain = personDateRepository.getBy(dto.getUser().getUsername(), targetSchoolId, startOfToday, startOfTomorrow);
			}
			if(domain == null) {
				throw new IllegalArgumentException(
						"Không tìm thấy bản ghi điểm danh của học sinh trong ngày và lớp đã chọn.");
			}
			if(domain.getUser() != null && domain.getUser().getId() != null) {
				dto.getUser().setId(domain.getUser().getId());	
			}
			
		}
		if (domain == null) {
			domain = new PersonDate();
			domain.setCreateDate(currentDate);
			domain.setCreatedBy(currentUserName);
			domain.setSchoolId(targetSchoolId);
			domain.setAttendanceClassId(targetAttendanceClassId);
			if (dto.getUser() != null && dto.getUser().getId() != null) {
				domain.setUser(userRepository.getOne(dto.getUser().getId()));
			}
		} else {
			// A filter in the browser must never reassign an existing register.
			targetSchoolId = attendanceSchool(domain);
		}
		ChoirAttendance choir = choirFor(domain, targetSchoolId);
		Long register = choir.register(domain.getUser(), domain.getAttendanceClassId());
		if (domain.getId() == null && targetAttendanceClassId != null) domain.setAttendanceClassId(register);
		List<PersonDate> records = Collections.singletonList(domain);
		if (domain.getCreateDate() != null && domain.getUser() != null
				&& (choir.inTree(register) || choir.member(domain.getUser()) || choir.isChoir(domain.getAttendanceClassId()))) {
			LocalDateTime start = domain.getCreateDate().withTime(0, 0, 0, 0);
			List<PersonDate> shared = sharedRows(personDateRepository.findForQrByUserDateAndSchool(
					domain.getUser().getUsername(), targetSchoolId, start, start.plusDays(1)), choir, register);
			if (!shared.isEmpty()) {
				records = shared;
				domain = registerRow(records, choir);
			}
		}
		domain.setModifiedBy(currentUserName);
		domain.setModifyDate(currentDate);
		
		// 1: có đi lễ ; 2: không đi lễ; 3: muộn; 5: ca đoàn; 6: Phép (lễ)
		if(dto.getStatusClass() != null) {
			if(dto.getStatusClass() == 1) {// có đi học giáo lý
			    LocalDateTime localDateTime = DateTime.now(AttendanceRules.TIME_ZONE).toLocalDateTime();
			    domain.setTimeGoToClass(localDateTime);
			}
			if(dto.getStatusClass() == 2) {// không đi học giáo lý
			    domain.setTimeGoToClass(null);
			}
			if(dto.getStatusClass() == 3) {// muộn => tách ra để sau này sửa thêm
			    LocalDateTime localDateTime = DateTime.now(AttendanceRules.TIME_ZONE).toLocalDateTime();
			    domain.setTimeGoToClass(localDateTime);
			}
			if(dto.getStatusClass() == 6) {// Phép
			    domain.setTimeGoToClass(null);
			}
			domain.setStatusClass(dto.getStatusClass());
		}
		
		if(dto.getExtraClass() != null) {
			if(dto.getExtraClass() == 1) {// có đi học giáo lý
			    LocalDateTime localDateTime = DateTime.now(AttendanceRules.TIME_ZONE).toLocalDateTime();
			    domain.setTimeGoToExtraClass(localDateTime);
			}
			if(dto.getExtraClass() == 2) {// không đi học giáo lý
			    domain.setTimeGoToExtraClass(null);
			}
			if(dto.getExtraClass() == 3) {// muộn => tách ra để sau này sửa thêm
			    LocalDateTime localDateTime = DateTime.now(AttendanceRules.TIME_ZONE).toLocalDateTime();
			    domain.setTimeGoToExtraClass(localDateTime);
			}
			if(dto.getExtraClass() == 6) {// Phép
			    domain.setTimeGoToExtraClass(null);
			}
			domain.setExtraClass(dto.getExtraClass());
		}
		
		if (dto.getStatusMass() != null) {
			int status = dto.getStatusMass();
			if (status == 1 && choir.member(domain.getUser())) status = 5;
			domain.setStatusMass(status);
			domain.setTimeGoToChurch(status == 1 || status == 3 || status == 5 ? currentDate : null);
		}
		
		if(dto.getDescription() != null) {
			domain.setDescription(dto.getDescription());	
		}
		
		personDateRepository.save(domain);
		for (PersonDate other : records) {
			if (other == domain) continue;
			if (dto.getStatusClass() != null && !choir.isChoir(other.getAttendanceClassId())) {
				other.setStatusClass(domain.getStatusClass());
				other.setTimeGoToClass(domain.getTimeGoToClass());
			} else if (dto.getStatusMass() == null && dto.getExtraClass() == null) continue;
			if (dto.getStatusMass() != null) {
				other.setStatusMass(domain.getStatusMass());
				other.setTimeGoToChurch(domain.getTimeGoToChurch());
			}
			if (dto.getExtraClass() != null) {
				other.setExtraClass(domain.getExtraClass());
				other.setTimeGoToExtraClass(domain.getTimeGoToExtraClass());
			}
			other.setModifiedBy(currentUserName);
			other.setModifyDate(currentDate);
			personDateRepository.save(other);
		}
		return attendanceView(records, choir);
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public PersonDateDto saveByQr(PersonDateDto dto, String attendanceDate) {
		if (dto == null || dto.getUser() == null || dto.getUser().getUsername() == null
				|| dto.getUser().getUsername().trim().length() == 0) {
			throw new IllegalArgumentException("Mã học sinh trong QR không hợp lệ.");
		}
		boolean markMass = Integer.valueOf(1).equals(dto.getStatusMass());
		boolean markClass = Integer.valueOf(1).equals(dto.getStatusClass());
		boolean markExtraClass = Integer.valueOf(1).equals(dto.getExtraClass());
		int selectedTypeCount = (markMass ? 1 : 0) + (markClass ? 1 : 0) + (markExtraClass ? 1 : 0);
		if (selectedTypeCount != 1
				|| (dto.getStatusMass() != null && !markMass)
				|| (dto.getStatusClass() != null && !markClass)
				|| (dto.getExtraClass() != null && !markExtraClass)) {
			throw new IllegalArgumentException("Loại điểm danh QR không hợp lệ.");
		}
		AttendanceConfigDto config = attendanceConfigService.getConfig();
		LocalDateTime qrScanTime = DateTime.now(AttendanceRules.TIME_ZONE).toLocalDateTime();
		boolean massOpen = AttendanceRules.isMassOpen(config, qrScanTime);
		if (markMass && !massOpen) {
			throw new IllegalArgumentException("QR Lễ đã khóa từ " + config.getQrSwitchTime() + ".");
		}
		if ((markClass || markExtraClass) && massOpen) {
			throw new IllegalArgumentException("QR Giáo lý và Ngoại khóa chỉ mở từ " + config.getQrSwitchTime() + ".");
		}

		Integer targetSchoolId = normalizeAttendanceSchoolId(dto.getSchoolId());
		LocalDate selectedDate = parseAttendanceDate(attendanceDate);
		LocalDateTime start = selectedDate.toDateTimeAtStartOfDay().toLocalDateTime();
		LocalDateTime end = start.plusDays(1);
		String username = dto.getUser().getUsername().trim();
		List<PersonDate> matches = personDateRepository.findForQrByUserDateAndSchool(
				username, targetSchoolId, start, end);
		if (matches == null || matches.isEmpty()) {
			throw new IllegalArgumentException(
					"Không tìm thấy học sinh có mã " + username + " trong bảng điểm danh ngày "
					+ selectedDate.toString("dd/MM/yyyy") + ".");
		}

		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		String currentUserName = "Unknown User";
		if (authentication != null) {
			User modifiedUser = (User) authentication.getPrincipal();
			currentUserName = modifiedUser.getUsername();
		}
		ChoirAttendance choir = choirFor(matches.get(0), targetSchoolId);
		boolean member = choir.member(matches.get(0).getUser());
		User student = matches.get(0).getUser();
		Long primary = choir.root(ChoirAttendance.primary(student));
		Long register = choir.inTree(dto.getAttendanceClassId()) ? choir.register(student, dto.getAttendanceClassId()) : primary;
		if (register == null) register = choir.register(student, matches.get(0).getAttendanceClassId());
		List<PersonDate> shared = sharedRows(matches, choir, register);
		boolean useShared = !shared.isEmpty() && (choir.inTree(register) || member
				|| shared.stream().anyMatch(item -> choir.isChoir(item.getAttendanceClassId())));
		if (useShared) {
			PersonDate main = registerRow(shared, choir);
			matches = new ArrayList<>(shared);
			if (markClass) matches.removeIf(row -> row != main && choir.isChoir(row.getAttendanceClassId()));
			if (matches.stream().anyMatch(row -> recordedForQr(row, markMass, markClass))) {
				PersonDateDto previous = attendanceView(shared, choir);
				previous.setQrAlreadyRecorded(true);
				return previous;
			}
		}
		LocalDateTime now = qrScanTime;
		PersonDate firstSaved = null;
		boolean allAlreadyRecorded = true;
		for (PersonDate domain : matches) {
			boolean alreadyRecorded = recordedForQr(domain, markMass, markClass);
			if (!alreadyRecorded) {
				allAlreadyRecorded = false;
				if (markMass) {
					domain.setStatusMass(member ? 5 : AttendanceRules.qrStatus(config, true, now));
					domain.setTimeGoToChurch(now);
				} else if (markClass) {
					domain.setStatusClass(AttendanceRules.qrStatus(config, false, now));
					domain.setTimeGoToClass(now);
				} else {
					domain.setExtraClass(1);
					domain.setTimeGoToExtraClass(now);
				}
				domain.setModifiedBy(currentUserName);
				domain.setModifyDate(now);
				domain = personDateRepository.save(domain);
			}
			if (firstSaved == null) {
				firstSaved = domain;
			}
		}
		PersonDateDto result = useShared
				? attendanceView(shared, choir) : new PersonDateDto(firstSaved);
		result.setChoirMember(member);
		result.setQrAlreadyRecorded(allAlreadyRecorded);
		return result;
	}

	private boolean recordedForQr(PersonDate row, boolean mass, boolean lesson) {
		if (mass) return hasRecordedQrAttendance(row.getStatusMass(), row.getTimeGoToChurch(), true);
		if (lesson) return hasRecordedQrAttendance(row.getStatusClass(), row.getTimeGoToClass(), false);
		return hasRecordedQrAttendance(row.getExtraClass(), row.getTimeGoToExtraClass(), false);
	}

	private boolean hasRecordedQrAttendance(Integer status, LocalDateTime time, boolean mass) {
		return time != null && (Integer.valueOf(1).equals(status) || Integer.valueOf(3).equals(status)
				|| (mass && Integer.valueOf(5).equals(status)));
	}

	@Override
	public boolean deleteObject(Long id) {
		if(id == null) {
			return false;
		}
		PersonDate domain = personDateRepository.getOne(id);
		if(domain == null) {
			return false;
		}
		personDateRepository.delete(domain);
		return true;
	}

	private Integer normalizeAttendanceSchoolId(Integer schoolId) {
		Integer target = schoolId == null ? Integer.valueOf(2) : schoolId;
		if (!Integer.valueOf(1).equals(target) && !Integer.valueOf(2).equals(target)) {
			throw new IllegalArgumentException("SchoolId điểm danh không hợp lệ.");
		}
		return target;
	}

	private LocalDate parseAttendanceDate(String attendanceDate) {
		if (attendanceDate != null && attendanceDate.trim().length() > 0) {
			DateTimeFormatter formatter = DateTimeFormat.forPattern("yyyy-MM-dd");
			return formatter.parseLocalDate(attendanceDate.trim());
		}
		return LocalDate.now();
	}

	private List<User> getAttendanceStudents(Long classId, ChoirAttendance choir) {
		List<User> result = new ArrayList<User>();
		if (classId == null) { return result; }
		Set<Long> branch = choir.branch(classId);
		List<User> users = branch.size() == 1 ? userRepository.getUsersByEnrollmentClass(classId.intValue())
				: userRepository.getUsersByEnrollmentClassIds(new ArrayList<>(branch));
		if (users == null) { return result; }
		for (User user : users) {
			if (user != null && user.getId() != null && Boolean.TRUE.equals(user.getActive())) {
				result.add(user);
			}
		}
		return result;
	}

	private HashSet<Long> getExistingAttendanceUserIds(
			List<User> students, ChoirAttendance choir,
			Integer schoolId,
			Long classId,
			LocalDateTime startDate,
			LocalDateTime endDate) {
		HashSet<Long> result = new HashSet<Long>();
		List<Long> userIds = new ArrayList<Long>();
		for (User student : students) {
			if (student != null && student.getId() != null) { userIds.add(student.getId()); }
		}
		if (userIds.isEmpty()) { return result; }
		List<PersonDate> existing = choir.enabled() || choir.inTree(classId)
				? personDateRepository.findByUserIdsAndDateAndSchoolId(userIds, startDate, endDate, schoolId)
				: personDateRepository.findByUserIdsDateSchoolAndClass(userIds, startDate, endDate, schoolId, classId);
		if (existing == null) { return result; }
		for (PersonDate item : existing) {
			if (item != null && item.getUser() != null && item.getUser().getId() != null) {
				Long recorded = item.getAttendanceClassId();
				if (recorded == null || choir.register(item.getUser(), classId).equals(choir.register(item.getUser(), recorded))) {
					result.add(item.getUser().getId());
				}
			}
		}
		return result;
	}

	private String getAttendanceStudentName(User student) {
		if (student != null && student.getPerson() != null) {
			String displayName = student.getPerson().getDisplayName();
			if (displayName != null && displayName.trim().length() > 0) {
				return displayName.trim();
			}
		}
		return student == null || student.getUsername() == null ? "Không rõ học sinh" : student.getUsername();
	}

	private PersonDateClassReportDto buildAttendanceClassReport(
			Long classId,
			Integer schoolId,
			LocalDateTime startDate,
			LocalDateTime endDate,
			int createdStudents, ChoirAttendance choir) {
		PersonDateClassReportDto report = new PersonDateClassReportDto();
		report.setClassId(classId);
		EnrolmentClass enrolmentClass = classId == null ? null : enrolmentClassRepository.findOne(classId);
		report.setClassName(enrolmentClass == null ? "Lớp không xác định" : enrolmentClass.getName());
		List<User> students = getAttendanceStudents(classId, choir);
		HashSet<Long> existingUserIds = getExistingAttendanceUserIds(
				students, choir, schoolId, classId, startDate, endDate);
		List<String> missingNames = new ArrayList<String>();
		for (User student : students) {
			if (!existingUserIds.contains(student.getId())) {
				missingNames.add(getAttendanceStudentName(student));
			}
		}
		report.setTotalStudents(students.size());
		report.setExistingStudents(existingUserIds.size());
		report.setCreatedStudents(createdStudents);
		report.setMissingStudentNames(missingNames);
		return report;
	}

	@Override
	public List<PersonDateClassReportDto> getAttendanceClassStatuses(String attendanceDate, Integer schoolId) {
		Integer targetSchoolId = normalizeAttendanceSchoolId(schoolId);
		LocalDate selectedDate = parseAttendanceDate(attendanceDate);
		LocalDateTime start = selectedDate.toDateTimeAtStartOfDay().toLocalDateTime();
		LocalDateTime end = start.plusDays(1);
		List<PersonDateClassReportDto> result = new ArrayList<PersonDateClassReportDto>();
		List<Long> classIds = enrolmentClassRepository.findIdsBySchoolId(targetSchoolId);
		if (classIds == null) { return result; }
		ChoirAttendance choir = ChoirAttendance.load(manager, targetSchoolId);
		for (Long classId : classIds) {
			result.add(buildAttendanceClassReport(classId, targetSchoolId, start, end, 0, choir));
		}
		return result;
	}

	@Transactional(rollbackFor = Exception.class)
	@Override
	public boolean saveListByEnrollmentClass(int enrollmentClass, String attendanceDate, Integer schoolId) {
		Integer targetSchoolId = normalizeAttendanceSchoolId(schoolId);
		List<Long> classIds = new ArrayList<Long>();
		if (enrollmentClass == 0) {
			classIds.addAll(enrolmentClassRepository.findIdsBySchoolId(targetSchoolId));
		} else {
			classIds.add(Long.valueOf(enrollmentClass));
		}
		PersonDateBulkCreateDto dto = new PersonDateBulkCreateDto();
		dto.setAttendanceDate(attendanceDate);
		dto.setSchoolId(targetSchoolId);
		dto.setClassIds(classIds);
		return !saveListByEnrollmentClasses(dto).isEmpty();
	}

	@Transactional(rollbackFor = Exception.class)
	@Override
	public List<PersonDateClassReportDto> saveListByEnrollmentClasses(PersonDateBulkCreateDto dto) {
		if (dto == null || dto.getClassIds() == null || dto.getClassIds().isEmpty()) {
			throw new IllegalArgumentException("Hãy chọn ít nhất một lớp để tạo bảng điểm danh.");
		}
		Integer targetSchoolId = normalizeAttendanceSchoolId(dto.getSchoolId());
		LocalDate selectedDate = parseAttendanceDate(dto.getAttendanceDate());
		LocalDateTime startOfSelectedDate = selectedDate.toDateTimeAtStartOfDay().toLocalDateTime();
		LocalDateTime startOfNextDate = startOfSelectedDate.plusDays(1);
		List<Long> schoolClassIds = enrolmentClassRepository.findIdsBySchoolId(targetSchoolId);
		LinkedHashSet<Long> selectedClassIds = new LinkedHashSet<Long>();
		for (Long classId : dto.getClassIds()) {
			if (classId != null && schoolClassIds != null && schoolClassIds.contains(classId)) {
				selectedClassIds.add(classId);
			}
		}
		if (selectedClassIds.isEmpty() || selectedClassIds.size() > 500) {
			throw new IllegalArgumentException("Danh sách lớp điểm danh không hợp lệ.");
		}

		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		String currentUserName = "Unknown User";
		if (authentication != null) {
			User modifiedUser = (User) authentication.getPrincipal();
			currentUserName = modifiedUser.getUsername();
		}

		ChoirAttendance choir = ChoirAttendance.load(manager, targetSchoolId);
		Map<Long, Set<Long>> pendingByRegister = new LinkedHashMap<>();
		List<PersonDate> personDates = new ArrayList<PersonDate>();
		List<Long> processedClassIds = new ArrayList<Long>();
		List<Integer> createdCounts = new ArrayList<Integer>();
		for (Long classId : selectedClassIds) {
			List<User> students = getAttendanceStudents(classId, choir);
			HashSet<Long> existingUserIds = getExistingAttendanceUserIds(
					students, choir, targetSchoolId, classId, startOfSelectedDate, startOfNextDate);
			int createdCount = 0;
			for (User user : students) {
				Long register = choir.register(user, classId);
				if (existingUserIds.contains(user.getId()) ||
						!pendingByRegister.computeIfAbsent(register, k -> new HashSet<>()).add(user.getId())) continue;
				PersonDate personDate = new PersonDate();
				personDate.setUser(user);
				personDate.setSchoolId(targetSchoolId);
				personDate.setAttendanceClassId(register);
				personDate.setStatusClass(2);
				personDate.setStatusMass(2);
				personDate.setExtraClass(2);
				personDate.setCreateDate(startOfSelectedDate);
				personDate.setModifyDate(startOfSelectedDate);
				personDate.setCreatedBy(currentUserName);
				personDate.setModifiedBy(currentUserName);
				personDates.add(personDate);
				createdCount++;
			}
			processedClassIds.add(classId);
			createdCounts.add(Integer.valueOf(createdCount));
		}

		if (!personDates.isEmpty()) {
			List<PersonDate> savedPersonDates = personDateRepository.save(personDates);
			manager.flush();
			List<Long> ids = new ArrayList<Long>();
			for (PersonDate item : savedPersonDates) {
				if (item != null && item.getId() != null) { ids.add(item.getId()); }
			}
			if (!ids.isEmpty()) {
				Query updateQuery = manager.createQuery(
						"update PersonDate p set p.createDate = :createDate, p.modifyDate = :modifyDate, "
						+ "p.createdBy = :createdBy, p.modifiedBy = :modifiedBy where p.id in (:ids)");
				updateQuery.setParameter("createDate", startOfSelectedDate);
				updateQuery.setParameter("modifyDate", startOfSelectedDate);
				updateQuery.setParameter("createdBy", currentUserName);
				updateQuery.setParameter("modifiedBy", currentUserName);
				updateQuery.setParameter("ids", ids);
				updateQuery.executeUpdate();
				manager.flush();
				manager.clear();
			}
		}

		List<PersonDateClassReportDto> reports = new ArrayList<PersonDateClassReportDto>();
		for (int i = 0; i < processedClassIds.size(); i++) {
			reports.add(buildAttendanceClassReport(
					processedClassIds.get(i), targetSchoolId, startOfSelectedDate, startOfNextDate,
					createdCounts.get(i).intValue(), choir));
		}
		return reports;
	}
}
