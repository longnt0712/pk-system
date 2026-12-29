package com.globits.richy.service.impl;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.LinkedHashSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import com.globits.richy.domain.Topic;
import com.globits.richy.domain.Question;
import com.globits.richy.domain.QuestionTopic;
import com.globits.richy.repository.TopicRepository;
import org.springframework.security.access.AccessDeniedException;

import javax.persistence.EntityManager;
import javax.persistence.Query;
import javax.persistence.TypedQuery;
import javax.persistence.LockModeType;

import org.joda.time.LocalDateTime;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.globits.richy.domain.Answer;
import com.globits.richy.domain.QuestionAnswer;
import com.globits.richy.domain.QuestionAnswerTestResult;
import com.globits.richy.question.ComprehensiveListeningScore;
import com.globits.richy.question.ComprehensiveFindMistakes;
import com.globits.richy.question.IeltsNumberedAnswers;
import com.globits.richy.domain.TestResult;
import com.globits.richy.domain.LearningDraft;
import com.globits.richy.domain.EnrolmentClassScheduleTask;
import com.globits.richy.domain.EnrolmentClass;
import com.globits.richy.dto.QuestionAnswerDto;
import com.globits.richy.dto.QuestionAnswerTestResultDto;
import com.globits.richy.dto.TestResultDto;
import com.globits.richy.dto.ComprehensiveAssignmentSectionDto;
import com.globits.richy.dto.LearningDraftDto;
import com.globits.richy.dto.TestResultStudyCalendarItemDto;
import com.globits.richy.repository.AnswerRepository;
import com.globits.richy.repository.QuestionAnswerRepository;
import com.globits.richy.repository.QuestionAnswerTestResultRepository;
import com.globits.richy.repository.QuestionRepository;
import com.globits.richy.repository.TestResultRepository;
import com.globits.richy.repository.LearningDraftRepository;
import com.globits.richy.repository.EnrolmentClassScheduleTaskRepository;
import com.globits.richy.repository.EnrolmentClassRepository;
import com.globits.richy.service.EnrolmentClassService;
import com.globits.richy.service.TestResultService;
import com.globits.security.domain.Role;
import com.globits.security.domain.User;
import com.globits.security.dto.UserDto;
import com.globits.security.repository.UserRepository;
import org.owasp.validator.html.AntiSamy;
import org.owasp.validator.html.CleanResults;
import org.owasp.validator.html.Policy;

@Service
public class TestResultServiceImpl implements TestResultService {
	private static final Pattern DAILY_LISTENING_SCORE = Pattern.compile(
			"^\\s*GAPS\\s+([0-9]+(?:\\.[0-9]+)?)%\\s*$",
			Pattern.CASE_INSENSITIVE);
	@Autowired
	EntityManager manager;
	@Autowired
	TestResultRepository testResultRepository;
	@Autowired
	LearningDraftRepository learningDraftRepository;
	@Autowired
	UserRepository userRepository;
	@Autowired
	QuestionAnswerTestResultRepository questionAnswerTestResultRepository;
	@Autowired
	QuestionAnswerRepository questionAnswerRepository;
	@Autowired
	AnswerRepository answerRepository;
	@Autowired
	QuestionRepository questionRepository;
	@Autowired
	TopicRepository topicRepository;
	@Autowired
	EnrolmentClassScheduleTaskRepository scheduleTaskRepository;
	@Autowired
	EnrolmentClassRepository enrolmentClassRepository;
    @Autowired
    EnrolmentClassService enrolmentClassService;

	private String resultGroupClause(String group) {
		if ("VOCAB".equals(group)) { return " and s.testType = 1 "; }
		if ("DAILY_LISTENING".equals(group)) { return " and s.testType = 3 "; }
		if ("IELTS".equals(group)) { return " and s.testType in (2,4) "; }
		if ("WRITING".equals(group)) { return " and s.testType = 7 "; }
		if ("COMPREHENSIVE".equals(group)) { return " and s.testType = 6 "; }
		if ("BATTLE".equals(group)) { return " and s.testType = 5 "; }
		if (group == null || "ALL".equals(group)) { return ""; }
		throw new IllegalArgumentException("Unknown result group");
	}

	private void addQuestionTopics(Question question, Set<Topic> topics) {
		Set<Long> visited = new HashSet<Long>();
		while (question != null && visited.add(question.getId())) {
			if (question.getQuestionTopics() != null) {
				for (QuestionTopic link : question.getQuestionTopics()) { if (link.getTopic() != null) { topics.add(link.getTopic()); } }
			}
			question = question.getParent();
		}
	}

	private Set<Topic> completedTopics(TestResultDto dto, Set<Topic> topics) {
		Set<Topic> completed = new LinkedHashSet<Topic>();
		if (!Integer.valueOf(1).equals(dto.getTestType()) || dto.getCompletedVocabularyTopicIds() == null) { return completed; }
		if (dto.getCompletedVocabularyTopicIds().size() > 100) { throw new IllegalArgumentException("Tối đa 100 topic hoàn thành."); }
		for (Long id : new LinkedHashSet<Long>(dto.getCompletedVocabularyTopicIds())) {
			Topic found = null;
			if (topics != null) { for (Topic topic : topics) { if (topic.getId().equals(id)) { found = topic; break; } } }
			if (found == null) { throw new IllegalArgumentException("Topic hoàn thành không thuộc bài đã làm."); }
			completed.add(found);
		}
		return completed;
	}
	
	@Override
	@Transactional(readOnly = true)
	public Page<TestResultDto> getPageObject(TestResultDto searchDto, int pageIndex, int pageSize) {
        searchDto = scopeResultSearch(searchDto);

	    if (pageIndex > 0)
	        pageIndex = pageIndex - 1;
	    else
	        pageIndex = 0;

	    Pageable pageable = new PageRequest(pageIndex, pageSize);

	    String textSearch = searchDto.getTextSearch();
	    String grade = searchDto.getGrade();
	    Integer schoolId = searchDto.getSchoolId();
	    Integer enrollmentClassId = searchDto.getEnrollmentClassId();

	    String sql =
	            "select new com.globits.richy.dto.TestResultDto(s) "
	            + "from TestResult s where (1=1)";

	    String sqlCount =
	            "select count(s.id) "
	            + "from TestResult s where (1=1)";

	    String whereClause = resultGroupClause(searchDto.getResultGroup());

	    if (searchDto.getUser() != null) {
	        whereClause += " and s.user.id = :userId ";
	    }

	    if (searchDto.getTestType() != null
	            && searchDto.getTestType() != 0) {
	        whereClause += " and s.testType = :testType ";
	    }

	    if (textSearch != null && textSearch.length() > 0) {
	        whereClause += " and (s.testName like :textSearch or exists (select t.id from TestResult tr join tr.topics t where tr.id = s.id and t.name like :textSearch)) ";
	    }

	    if (grade != null && grade.length() > 0) {
	        whereClause += " and s.user.person.displayName like :grade ";
	    }
	    
	    if (enrollmentClassId != null && enrollmentClassId != 0) {
	        whereClause += " and s.user.person.enrollmentClassId = :enrollmentClassId ";
	    }

	    // ===== FILTER SCHOOL =====
	    if (schoolId != null && schoolId != 0) {
	        whereClause +=
	                " and s.user.person.enrollmentClassId in "
	                + "(select ec.id from EnrolmentClass ec "
	                + "where ec.schoolId = :schoolId) ";
	    }

	    if (searchDto.getStartDate() != null
	            && searchDto.getEndDate() != null) {

	        whereClause +=
	                " and (s.createDate >= :startDate "
	                + "and s.createDate < :endDate)";
	    }

	    sql += whereClause + " order by s.createDate DESC";
	    sqlCount += whereClause;

	    Query q = manager.createQuery(sql, TestResultDto.class);
	    Query qCount = manager.createQuery(sqlCount);

	    if (searchDto.getTestType() != null
	            && searchDto.getTestType() != 0) {

	        q.setParameter("testType", searchDto.getTestType());
	        qCount.setParameter("testType", searchDto.getTestType());
	    }

	    if (searchDto.getUser() != null) {
	        q.setParameter("userId", searchDto.getUser().getId());
	        qCount.setParameter("userId", searchDto.getUser().getId());
	    }

	    if (textSearch != null && textSearch.length() > 0) {
	        q.setParameter("textSearch", "%" + textSearch + "%");
	        qCount.setParameter("textSearch", "%" + textSearch + "%");
	    }

	    if (grade != null && grade.length() > 0) {
	        q.setParameter("grade", "%" + grade + "%");
	        qCount.setParameter("grade", "%" + grade + "%");
	    }
	    
	    if (enrollmentClassId != null && enrollmentClassId != 0) {
	        q.setParameter("enrollmentClassId", enrollmentClassId);
	        qCount.setParameter("enrollmentClassId", enrollmentClassId);
	    }

	    // ===== SCHOOL PARAM =====
	    if (schoolId != null && schoolId != 0) {
	        q.setParameter("schoolId", schoolId);
	        qCount.setParameter("schoolId", schoolId);
	    }

	    if (searchDto.getStartDate() != null
	            && searchDto.getEndDate() != null) {

	        LocalDateTime startDate = searchDto.getStartDate();
	        startDate = startDate.plusDays(1).withHourOfDay(0);

	        LocalDateTime endDate = searchDto.getEndDate();
	        endDate = endDate.plusDays(2).withHourOfDay(0);

	        q.setParameter("startDate", startDate);
	        qCount.setParameter("startDate", startDate);

	        q.setParameter("endDate", endDate);
	        qCount.setParameter("endDate", endDate);
	    }

	    q.setFirstResult(pageIndex * pageSize);
	    q.setMaxResults(pageSize);

	    Long numberResult = (Long) qCount.getSingleResult();

	    List<TestResultDto> results = q.getResultList();
	    User currentUser = getCurrentUser();
	    for (TestResultDto result : results) {
	        TestResult domain = result == null || result.getId() == null
	                ? null : testResultRepository.findOne(result.getId());
	        result.setCanDelete(canDeleteTestResult(currentUser, domain));
	    }

	    return new PageImpl<TestResultDto>(
	            results,
	            pageable,
	            numberResult
	    );
	}
	
	@Override
	@Transactional(readOnly = true)
	public List<TestResultDto> getRanking(TestResultDto searchDto) {
		Integer requestedLimit = searchDto.getNumberOfRanking();
		int limit = requestedLimit == null ? 10 : requestedLimit;
		if (limit <= 0) {
			return new ArrayList<>();
		}

		String grade = searchDto.getGrade();
		Integer enrollmentClassId = searchDto.getEnrollmentClassId();
		boolean filterGrade = grade != null && !grade.isEmpty();
		boolean filterClass = enrollmentClassId != null && enrollmentClassId != 0;
		boolean filterDates = searchDto.getStartDate() != null && searchDto.getEndDate() != null;

		// Keep active users with no matching Daily Vocab result in the ranking.
		StringBuilder hql = new StringBuilder(
				"select u.id, u.username, p.id, p.firstName, p.lastName, p.enrollmentClassId, "
				+ "count(s.id), sum(s.numberOfWords) "
				+ "from User u left join u.person p "
				+ "left join TestResult s on s.user = u and s.testType = 1 "
				+ "and (s.resultStatus is null or s.resultStatus = 'SUCCESS')");
		if (filterDates) {
			hql.append(" and s.createDate >= :startDate and s.createDate < :endDate");
		}
		hql.append(" where u.active = true");
		if (filterClass) {
			hql.append(" and p.enrollmentClassId = :enrollmentClassId");
		}
		if (filterGrade) {
			hql.append(" and p.displayName like :grade");
		}
		hql.append(" group by u.id, u.username, p.id, p.firstName, p.lastName, p.enrollmentClassId order by u.id");

		TypedQuery<Object[]> query = manager.createQuery(hql.toString(), Object[].class);
		if (filterDates) {
			query.setParameter("startDate", searchDto.getStartDate().plusDays(1).withHourOfDay(0));
			query.setParameter("endDate", searchDto.getEndDate().plusDays(2).withHourOfDay(0));
		}
		if (filterClass) {
			query.setParameter("enrollmentClassId", enrollmentClassId);
		}
		if (filterGrade) {
			query.setParameter("grade", "%" + grade + "%");
		}

		List<TestResultDto> scores = new ArrayList<>();
		for (Object[] row : query.getResultList()) {
			UserDto user = new UserDto();
			user.setId((Long) row[0]);
			user.setUsername((String) row[1]);
			if (row[2] != null) {
				user.setFirstName((String) row[3]);
				user.setLastName((String) row[4]);
				user.setDisplayName(user.getFirstName() + " " + user.getLastName());
			}
			if (row[5] != null) {
				user.getEnrollmentClassIds().add(((Number) row[5]).longValue());
			}
			TestResultDto score = new TestResultDto();
			score.setUser(user);
			score.setTestTakerName(user.getDisplayName());
			score.setTimes(((Number) row[6]).intValue());
			score.setNumberOfWords(row[7] == null ? 0 : ((Number) row[7]).intValue());
			scores.add(score);
		}

		int size = Math.min(limit, scores.size());
		scores.sort(Comparator.comparingInt(TestResultDto::getTimes).reversed());
		List<TestResultDto> ranking = new ArrayList<>(scores.subList(0, size));
		scores.sort(Comparator.comparingInt(TestResultDto::getNumberOfWords).reversed());
		ranking.addAll(scores.subList(0, size));
		loadRankingMemberships(ranking);
		return ranking;
	}

	private void loadRankingMemberships(List<TestResultDto> ranking) {
		Map<Long, UserDto> users = new HashMap<>();
		for (TestResultDto score : ranking) {
			UserDto user = score.getUser();
			users.put(user.getId(), user);
		}
		List<Long> ids = new ArrayList<>(users.keySet());
		// Batch only when a caller requests a ranking large enough to approach SQL Server's parameter limit.
		for (int start = 0; start < ids.size(); start += 1000) {
			List<Object[]> memberships = manager.createQuery(
					"select u.id, classId from User u join u.enrollmentClassIds classId where u.id in :ids",
					Object[].class)
					.setParameter("ids", ids.subList(start, Math.min(start + 1000, ids.size())))
					.getResultList();
			for (Object[] membership : memberships) {
				users.get((Long) membership[0]).getEnrollmentClassIds().add((Long) membership[1]);
			}
		}
	}

	@Override
	public List<TestResultStudyCalendarItemDto> getStudyCalendar(TestResultDto searchDto) {
        searchDto = scopeResultSearch(searchDto);
		List<TestResultStudyCalendarItemDto> calendarItems =
				new ArrayList<TestResultStudyCalendarItemDto>();

		if (searchDto == null) {
			searchDto = new TestResultDto();
		}

		Integer year = searchDto.getCalendarYear();
		Integer month = searchDto.getCalendarMonth();
		LocalDateTime now = LocalDateTime.now();

		if (year == null || year < 2000 || year > 2100) {
			year = now.getYear();
		}
		if (month == null || month < 1 || month > 12) {
			month = now.getMonthOfYear();
		}

		Long userId = null;
		if (searchDto.getUser() != null && searchDto.getUser().getId() != null) {
			userId = searchDto.getUser().getId();
		} else {
			Authentication authentication =
					SecurityContextHolder.getContext().getAuthentication();
			if (authentication != null && authentication.getPrincipal() instanceof User) {
				userId = ((User) authentication.getPrincipal()).getId();
			}
		}

		// A calendar is always personal. Never aggregate every student's activity
		// when no student can be resolved from the request/current session.
		if (userId == null) {
			return calendarItems;
		}

		LocalDateTime monthStart = new LocalDateTime(year, month, 1, 0, 0);
		LocalDateTime nextMonthStart = monthStart.plusMonths(1);

		Query query = manager.createQuery(
				"select s from TestResult s "
				+ "where s.user.id = :userId "
				+ "and s.createDate >= :monthStart "
				+ "and s.createDate < :nextMonthStart "
				+ resultGroupClause(searchDto.getResultGroup())
				+ "order by s.createDate asc");
		query.setParameter("userId", userId);
		query.setParameter("monthStart", monthStart);
		query.setParameter("nextMonthStart", nextMonthStart);

		@SuppressWarnings("unchecked")
		List<TestResult> results = query.getResultList();
		for (TestResult result : results) {
			calendarItems.add(new TestResultStudyCalendarItemDto(result));
		}

		return calendarItems;
	}

	@Override
	public List<TestResultDto> getListObject(TestResultDto searchDto, int pageIndex, int pageSize) {
		return null;
	}

	@Override
	@Transactional(readOnly = true)
	public TestResultDto getObjectById(Long id) {
		TestResult domain = id == null ? null : testResultRepository.findOne(id);
		if (domain == null) { return null; }
        User reader = getCurrentUser();
        if (reader == null || reader.getId() == null || (!canReadAllResults(reader)
                && (domain.getUser() == null || !reader.getId().equals(domain.getUser().getId())))) {
            throw new AccessDeniedException("Bạn chỉ được xem kết quả của mình.");
        }
		TestResultDto dto = new TestResultDto(domain, true);
		populateResultStudentClass(dto, domain);
		dto.setCanEditWritingFeedback(canEditWritingFeedback(reader, domain));
        if ((IeltsNumberedAnswers.supports(domain.getTestType()) || Integer.valueOf(6).equals(domain.getTestType()))
                && domain.getAssignmentTaskId() != null
                && domain.getUser() != null && reader.getId().equals(domain.getUser().getId())
                && !hasRole(reader, "ROLE_ADMIN")
                && enrolmentClassService.isAssignedAnswerReviewLocked(
                        scheduleTaskRepository.findOne(domain.getAssignmentTaskId()), LocalDateTime.now())) {
            dto.restrictAnswerReview();
        }
		return dto;
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public TestResultDto saveWritingFeedback(Long id, TestResultDto dto) {
		TestResult domain = id == null ? null : testResultRepository.findOne(id);
		if (domain == null || !Integer.valueOf(7).equals(domain.getTestType())) {
			throw new IllegalArgumentException("Không tìm thấy kết quả IELTS Writing hợp lệ.");
		}
		User currentUser = getCurrentUser();
		if (!canEditWritingFeedback(currentUser, domain)) {
			throw new AccessDeniedException("Bạn không có quyền chấm bài Writing này.");
		}

		String band = dto == null || dto.getWritingTeacherBand() == null
				? null : dto.getWritingTeacherBand().trim();
		if (band != null && band.length() > 80) {
			throw new IllegalArgumentException("Band điểm không được dài quá 80 ký tự.");
		}
		if (band != null && band.length() == 0) { band = null; }

		String feedback = dto == null ? null : dto.getWritingTeacherFeedback();
		if (feedback != null && feedback.length() > 100000) {
			throw new IllegalArgumentException("Feedback không được dài quá 100.000 ký tự.");
		}
		domain.setWritingTeacherBand(band);
		domain.setWritingTeacherFeedback(sanitizeWritingFeedback(feedback));
		domain.setModifiedBy(currentUser.getUsername());
		domain.setModifyDate(LocalDateTime.now());
		domain = testResultRepository.save(domain);

		TestResultDto result = new TestResultDto(domain, true);
		populateResultStudentClass(result, domain);
		result.setCanEditWritingFeedback(true);
		return result;
	}

	private void populateResultStudentClass(TestResultDto dto, TestResult domain) {
		if (dto == null || domain == null) { return; }
		EnrolmentClass enrolmentClass = null;
		if (domain.getAssignmentTaskId() != null) {
			EnrolmentClassScheduleTask task = scheduleTaskRepository.findOne(domain.getAssignmentTaskId());
			if (task != null && task.getScheduleDay() != null) {
				enrolmentClass = task.getScheduleDay().getEnrolmentClass();
			}
		}
		User student = domain.getUser();
		if (enrolmentClass == null && student != null && student.getPerson() != null
				&& student.getPerson().getEnrollmentClassId() != null) {
			enrolmentClass = enrolmentClassRepository.findOne(
					student.getPerson().getEnrollmentClassId().longValue());
		}
		if (enrolmentClass == null && student != null && student.getEnrollmentClassIds() != null) {
			for (Long classId : student.getEnrollmentClassIds()) {
				if (classId == null) { continue; }
				enrolmentClass = enrolmentClassRepository.findOne(classId);
				if (enrolmentClass != null) { break; }
			}
		}
		if (enrolmentClass != null) {
			dto.setEnrollmentClassName(enrolmentClass.getName());
		}
	}

	private String sanitizeWritingFeedback(String html) {
		if (html == null || html.trim().length() == 0 || "<p><br></p>".equals(html.trim())) {
			return null;
		}
		try (InputStream input = Thread.currentThread().getContextClassLoader()
				.getResourceAsStream("antisamy.xml")) {
			if (input == null) { throw new IllegalStateException("Không tìm thấy chính sách lọc HTML."); }
			Policy policy = Policy.getInstance(input);
			CleanResults cleanResults = new AntiSamy().scan(html, policy);
			String clean = cleanResults.getCleanHTML();
			return clean == null || clean.trim().length() == 0 ? null : clean;
		} catch (Exception exception) {
			throw new IllegalArgumentException("Nội dung feedback không hợp lệ.", exception);
		}
	}

	private User getCurrentUser() {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || authentication.getName() == null) { return null; }
		return userRepository.findByUsername(authentication.getName());
	}

    private boolean canReadAllResults(User user) {
        if (user == null) { return false; }
        if (hasRole(user, "ROLE_ADMIN")) { return true; }
        if (hasRole(user, "ROLE_VIEWER") || hasRole(user, "ROLE_STUDENT")) { return false; }
        return hasRole(user, "ROLE_USER") || hasRole(user, "ROLE_STAFF")
            || hasRole(user, "ROLE_STAFF_MANAGEMENT") || hasRole(user, "ROLE_EDUCATION_MANAGEMENT")
            || hasRole(user, "ROLE_STUDENT_MANAGEMENT");
    }
    private TestResultDto scopeResultSearch(TestResultDto search) {
        User reader = getCurrentUser();
        if (reader == null || reader.getId() == null) { throw new AccessDeniedException("Bạn chưa đăng nhập."); }
        if (search == null) { search = new TestResultDto(); }
        if (!canReadAllResults(reader)) { search.setUser(new com.globits.security.dto.UserDto(reader)); }
        return search;
    }
	private boolean canEditWritingFeedback(User currentUser, TestResult result) {
		if (currentUser == null || currentUser.getId() == null || result == null
				|| !Integer.valueOf(7).equals(result.getTestType())) { return false; }
		if (hasRole(currentUser, "ROLE_ADMIN")) { return true; }
		return isPrimaryTeacherOfStudent(currentUser, result.getUser());
	}

	private boolean canDeleteTestResult(User currentUser, TestResult result) {
		if (currentUser == null || currentUser.getId() == null || result == null) { return false; }
		if (hasRole(currentUser, "ROLE_ADMIN")) { return true; }
		if (hasRole(currentUser, "ROLE_VIEWER") || hasRole(currentUser, "ROLE_STUDENT")) { return false; }
		boolean teacherRole = hasRole(currentUser, "ROLE_USER")
				|| hasRole(currentUser, "ROLE_STAFF")
				|| hasRole(currentUser, "ROLE_STAFF_MANAGEMENT")
				|| hasRole(currentUser, "ROLE_EDUCATION_MANAGEMENT")
				|| hasRole(currentUser, "ROLE_STUDENT_MANAGEMENT");
		return teacherRole && isPrimaryTeacherOfStudent(currentUser, result.getUser());
	}

	private boolean isPrimaryTeacherOfStudent(User currentUser, User student) {
		if (currentUser == null || currentUser.getId() == null || student == null) { return false; }
		Set<Long> classIds = new LinkedHashSet<Long>();
		if (student.getPerson() != null && student.getPerson().getEnrollmentClassId() != null) {
			classIds.add(student.getPerson().getEnrollmentClassId().longValue());
		}
		if (student.getEnrollmentClassIds() != null) { classIds.addAll(student.getEnrollmentClassIds()); }
		for (Long classId : classIds) {
			EnrolmentClass enrolmentClass = enrolmentClassRepository.findOne(classId);
			Set<Long> visited = new HashSet<Long>();
			while (enrolmentClass != null && enrolmentClass.getId() != null
					&& visited.add(enrolmentClass.getId())) {
				if (currentUser.getId().equals(enrolmentClass.getPrimaryTeacherId())) { return true; }
				enrolmentClass = enrolmentClass.getParent();
			}
		}
		return false;
	}

	private boolean hasRole(User user, String roleName) {
        return user != null && user.hasRole(roleName);
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public TestResultDto saveObject(TestResultDto dto) {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		User modifiedUser = null;
		LocalDateTime currentDate = LocalDateTime.now();
		String currentUserName = "Unknown User";
		if (authentication != null) {
			modifiedUser = (User) authentication.getPrincipal();
			currentUserName = modifiedUser.getUsername();
		}
		if(dto == null) {
			return new TestResultDto();
		}
		TestResult domain = null;
		boolean newResult = false;
		EnrolmentClassScheduleTask dailyVocabAssignedTask = null;
        Topic assignedVocabularyTopic = null;
        // Only the validated selected topic is allowed to become assignment evidence.
        if (!Integer.valueOf(1).equals(dto.getTestType()) || dto.getAssignmentTaskId() == null) {
            dto.setAssignmentTopicId(null);
        }
        boolean passedDailyVocab=true;
        boolean passedDailyListening=false;
        boolean passedComprehensive=true;

        // Retry is scoped to the authenticated student, never a client-supplied user.
        TestResult previousAttempt=findRetryAttempt(dto,modifiedUser);
        if(previousAttempt!=null)return new TestResultDto(previousAttempt);
        ComprehensiveAssignmentSectionDto comprehensiveSection=prepareComprehensiveSectionSubmission(dto,modifiedUser);
		
		//daily vocab
		if(Integer.valueOf(1).equals(dto.getTestType())) {
            if(dto.getTotalWord()==null||dto.getTotalWord()<=0||dto.getNumberOfWords()==null
                    ||dto.getNumberOfWords()<0||dto.getNumberOfWords()>dto.getTotalWord())
                throw new IllegalArgumentException("Số từ của kết quả Daily Vocab không hợp lệ.");
			passedDailyVocab=dto.checkRestult(dto);
		}
		if (Integer.valueOf(3).equals(dto.getTestType())) {
			Matcher score = DAILY_LISTENING_SCORE.matcher(dto.getTestTime() == null ? "" : dto.getTestTime());
			if (!score.matches()) {
				throw new IllegalArgumentException("Kết quả Daily Listening không hợp lệ.");
			}
			double percentage = Double.parseDouble(score.group(1));
			if (percentage < 0D || percentage > 100D) {
				throw new IllegalArgumentException("Điểm Daily Listening phải từ 0 đến 100%.");
			}
			Question dailySource = dto.getSourceQuestionId() == null ? null : questionRepository.findOne(dto.getSourceQuestionId());
			passedDailyListening = percentage >= (DailyListeningServiceImpl.isDailyTest(dailySource) ? 90D : 85D);
		}
		if (Integer.valueOf(6).equals(dto.getTestType()) || Integer.valueOf(7).equals(dto.getTestType())) {
			boolean writingTaskFound = false;
			int writingWordTotal = 0;
			Set<Long> expectedWritingQuestionIds = new HashSet<Long>();
			Set<Long> submittedWritingQuestionIds = new HashSet<Long>();
			Question sourceTest = dto.getSourceQuestionId() == null ? null : questionRepository.findOne(dto.getSourceQuestionId());
			if (Integer.valueOf(7).equals(dto.getTestType()) && (sourceTest == null || !"WRITING".equals(sourceTest.getTestFormat()))) {
				throw new IllegalArgumentException("Kết quả không thuộc một đề IELTS Writing hợp lệ.");
			}
			if (sourceTest != null && sourceTest.getSubQuestions() != null) {
				for (Question part : sourceTest.getSubQuestions()) {
					if (part == null || part.getSubQuestions() == null) { continue; }
					for (Question questionPackage : part.getSubQuestions()) {
						if (questionPackage == null || (questionPackage.getType() != 16 && questionPackage.getType() != 17)
								|| questionPackage.getSubQuestions() == null) { continue; }
						if (Integer.valueOf(7).equals(dto.getTestType()) && !dto.getCompletedParts().isEmpty()
								&& !dto.getCompletedParts().contains(questionPackage.getType() == 17 ? 2 : 1)) { continue; }
                        if(comprehensiveSection!=null&&!questionPackage.getSubQuestions().stream().anyMatch(q->q!=null&&comprehensiveSection.getQuestionIds().contains(q.getId())))continue;
						writingTaskFound = true;
						for (Question writingQuestion : questionPackage.getSubQuestions()) {
							if (writingQuestion != null && writingQuestion.getId() != null) {
								if(comprehensiveSection!=null&&!comprehensiveSection.getQuestionIds().contains(writingQuestion.getId()))continue;
								expectedWritingQuestionIds.add(writingQuestion.getId());
							}
						}
					}
				}
			}
			if (dto.getQuestionAnswerTestResult() != null) {
				for (QuestionAnswerTestResultDto result : dto.getQuestionAnswerTestResult()) {
					QuestionAnswer answer = result == null || result.getQuestionAnswer() == null
							|| result.getQuestionAnswer().getId() == null ? null
							: questionAnswerRepository.findOne(result.getQuestionAnswer().getId());
					Integer packageType = answer == null || answer.getQuestion() == null
							|| answer.getQuestion().getParent() == null ? null : answer.getQuestion().getParent().getType();
					if (Integer.valueOf(16).equals(packageType) || Integer.valueOf(17).equals(packageType)) {
						writingTaskFound = true;
						if (answer.getQuestion().getId() != null) { submittedWritingQuestionIds.add(answer.getQuestion().getId()); }
						String submitted = result.getClientAnswer() == null ? "" : result.getClientAnswer().trim();
						int wordCount = submitted.isEmpty() ? 0 : submitted.split("\\s+").length;
						writingWordTotal += wordCount;
						int threshold = Integer.valueOf(17).equals(packageType) ? 250 : 150;
						if (wordCount <= threshold) { passedComprehensive = false; }
					}
				}
			}
			if (writingTaskFound) {
				if (!submittedWritingQuestionIds.containsAll(expectedWritingQuestionIds)) { passedComprehensive = false; }
				dto.setNumberOfWords(writingWordTotal);
			}
		}
		
		
		if(dto.getId() != null) {
			domain = testResultRepository.getOne(dto.getId());
			if (domain == null || modifiedUser == null || domain.getUser() == null
					|| !domain.getUser().getId().equals(modifiedUser.getId())) {
				throw new AccessDeniedException("Bạn không được sửa kết quả của tài khoản khác.");
			}
			// A passed vocabulary completion is immutable: no later ID/topic/time forgery.
			if (Integer.valueOf(1).equals(domain.getTestType())) { return new TestResultDto(domain); }
            if(comprehensiveSection!=null){if(!java.util.Objects.equals(domain.getAssignmentSectionKey(),dto.getAssignmentSectionKey())||!java.util.Objects.equals(domain.getAssignmentTaskId(),dto.getAssignmentTaskId())||!java.util.Objects.equals(domain.getSourceQuestionId(),dto.getSourceQuestionId()))throw new IllegalArgumentException("Kết quả không thuộc phần bài đang nộp.");return new TestResultDto(domain);}
		}
		if (dto.getAssignmentTaskId() != null && Integer.valueOf(1).equals(dto.getTestType())) {
			dailyVocabAssignedTask = scheduleTaskRepository.findOne(dto.getAssignmentTaskId());
			if (dailyVocabAssignedTask == null || !"DAILY_VOCAB".equals(dailyVocabAssignedTask.getActivityType())) {
				// A completed attempt must never be lost because an old homework task was
				// deleted or changed while the browser was keeping a pending retry. Save it
				// as self-practice, without trusting the stale assignment reference.
				dto.setAssignmentTaskId(null);
				dailyVocabAssignedTask = null;
                dto.setAssignmentTopicId(null);
			} else {
                assignedVocabularyTopic = resolveAssignedVocabularyTopic(dailyVocabAssignedTask, dto.getAssignmentTopicId());
                if (dailyVocabAssignedTask.getTopics().size() > 1 && !belongsToAssignedClass(modifiedUser, dailyVocabAssignedTask)) {
                    throw new AccessDeniedException("Bạn không được nộp bài được giao của lớp này.");
                }
                dto.setAssignmentTopicId(assignedVocabularyTopic == null ? null : assignedVocabularyTopic.getId());
            }
		} else if (dto.getAssignmentTaskId() != null && Integer.valueOf(3).equals(dto.getTestType())) {
			EnrolmentClassScheduleTask assignedTask = scheduleTaskRepository.findOne(dto.getAssignmentTaskId());
            if (assignedTask == null || !"DAILY_LISTENING".equals(assignedTask.getActivityType())
                    || dto.getSourceQuestionId() == null
                    || (assignedTask.getSourceQuestion() != null
                            && !assignedTask.getSourceQuestion().getId().equals(dto.getSourceQuestionId()))
                    || (assignedTask.getTopic() == null && !DailyListeningServiceImpl.isDailyTest(assignedTask.getSourceQuestion()))) {
                throw new IllegalArgumentException("Kết quả không khớp với bài nghe/Track được giao.");
            }
            if (!belongsToAssignedClass(modifiedUser, assignedTask)) {
                throw new AccessDeniedException("Bạn không được nộp bài được giao của lớp này.");
            }
		} else if (Integer.valueOf(7).equals(dto.getTestType()) && !dto.getCompletedParts().isEmpty()
				&& dto.getAssignmentTaskId() == null) {
			if (dto.getCompletedParts().contains(null) || !Arrays.asList(1, 2).containsAll(dto.getCompletedParts())
					|| dto.getQuestionAnswerTestResult() == null || dto.getQuestionAnswerTestResult().isEmpty()) {
				throw new IllegalArgumentException("Writing Task được nộp không hợp lệ.");
			}
		} else if (!dto.getCompletedParts().isEmpty() || dto.getAssignmentTaskId() != null) {
			EnrolmentClassScheduleTask assignedTask = dto.getAssignmentTaskId() == null ? null
					: scheduleTaskRepository.findOne(dto.getAssignmentTaskId());
			boolean ieltsType = Integer.valueOf(2).equals(dto.getTestType()) || Integer.valueOf(4).equals(dto.getTestType())
					|| Integer.valueOf(6).equals(dto.getTestType()) || Integer.valueOf(7).equals(dto.getTestType());
			boolean matchingType = assignedTask != null && ((Integer.valueOf(2).equals(dto.getTestType())
					&& "IELTS_LISTENING".equals(assignedTask.getActivityType()))
					|| (Integer.valueOf(4).equals(dto.getTestType()) && "IELTS_READING".equals(assignedTask.getActivityType()))
					|| (Integer.valueOf(7).equals(dto.getTestType()) && "IELTS_WRITING".equals(assignedTask.getActivityType()))
					|| (Integer.valueOf(6).equals(dto.getTestType()) && "COMPREHENSIVE".equals(assignedTask.getActivityType())));
			int maximumPart = Integer.valueOf(6).equals(dto.getTestType()) ? 1
					: (Integer.valueOf(7).equals(dto.getTestType()) ? 2 : (Integer.valueOf(2).equals(dto.getTestType()) ? 4 : 3));
			boolean validParts = !dto.getCompletedParts().isEmpty();
			for (Integer part : dto.getCompletedParts()) {
				if (part == null || part < 1 || part > maximumPart) { validParts = false; }
			}
			if (!ieltsType || assignedTask == null || assignedTask.getIeltsTest() == null
					|| !assignedTask.getIeltsTest().getId().equals(dto.getSourceQuestionId())
					|| !validParts || !assignedTask.getIeltsParts().containsAll(dto.getCompletedParts()) || !matchingType
					|| dto.getQuestionAnswerTestResult() == null || dto.getQuestionAnswerTestResult().isEmpty()) {
				throw new IllegalArgumentException("Kết quả không khớp với đề IELTS và Part được giao.");
			}
		}
		Set<Topic> resultTopics = null;
		if (dto.getTopicIds() != null) {
			if (dto.getTopicIds().size() > 100) { throw new IllegalArgumentException("Tối đa 100 topic trong một kết quả."); }
			resultTopics = new LinkedHashSet<Topic>();
			for (Long id : new LinkedHashSet<Long>(dto.getTopicIds())) {
				Topic topic = id == null ? null : topicRepository.findOne(id);
				if (topic == null) { throw new IllegalArgumentException("Topic không còn tồn tại."); }
				resultTopics.add(topic);
			}
		}
		// The exercise may emit the topics of the played questions while a homework task
		// points at its containing topic. Persist the server-owned assignment topic as
		// evidence as well, so valid completions and pending retries are not rejected.
        if (assignedVocabularyTopic != null) {
            if (resultTopics == null) { resultTopics = new LinkedHashSet<Topic>(); }
            resultTopics.add(assignedVocabularyTopic);
        }
		if (dto.getSourceQuestionId() != null && !Integer.valueOf(1).equals(dto.getTestType())) {
			if (resultTopics == null) { resultTopics = new LinkedHashSet<Topic>(); }
			addQuestionTopics(questionRepository.findOne(dto.getSourceQuestionId()), resultTopics);
		}
        Set<Topic> completedVocabTopics = passedDailyVocab ? completedTopics(dto, resultTopics) : new LinkedHashSet<Topic>();
		if(domain != null) {
			domain.setModifiedBy(currentUserName);
			domain.setModifyDate(currentDate);
		}
		if(domain == null) {
			domain = new TestResult();
			newResult = true;
			if (supportsAttemptKey(dto.getTestType())) {
				domain.setClientAttemptKey(dto.getClientAttemptKey());
			}
			domain.setCreateDate(currentDate);
			domain.setCreatedBy(currentUserName);
		}
		User resultUser = null;
		if(dto.getTestType() != null && (dto.getTestType() == 1 || dto.getTestType() == 3 || dto.getTestType() == 6 || dto.getTestType() == 7 || !dto.getCompletedParts().isEmpty())
				&& modifiedUser != null && modifiedUser.getId() != null) {
			// Daily Vocab / Listening chỉ được ghi nhận cho chính tài khoản đang đăng nhập.
			resultUser = userRepository.findById(modifiedUser.getId());
		} else if(dto.getUser() != null && dto.getUser().getId() != null) {
			resultUser = userRepository.getOne(dto.getUser().getId());
		}
		if(resultUser != null) {
			User user = resultUser;
			if(user != null && user.getId() != null) {
				domain.setUser(user);	
			}
			
		}
		domain.setTestTakerName(dto.getTestTakerName());
		if (resultTopics != null) { domain.getTopics().clear(); domain.getTopics().addAll(resultTopics); }
		if (newResult && Integer.valueOf(1).equals(dto.getTestType())) {
			domain.getCompletedVocabularyTopics().addAll(completedVocabTopics);
		}
		domain.setTestName(dto.getTestName());
		domain.setTestTime(dto.getTestTime());
		domain.setTestType(dto.getTestType());
		if (Integer.valueOf(7).equals(dto.getTestType())) {
			domain.setAiGradingStatus("PENDING");
			domain.setAiGradingProvider(null);
			domain.setAiGradingModel(null);
			domain.setAiOverallBand(null);
			domain.setAiGradingFeedback(null);
			domain.setAiGradingError(null);
		}
		domain.setSourceQuestionId(dto.getSourceQuestionId());
		domain.setCompletedPart(dto.getCompletedPart());
		domain.setCompletedParts(dto.getCompletedParts());
		domain.setAssignmentTaskId(dto.getAssignmentTaskId());
        domain.setAssignmentSectionKey(dto.getAssignmentSectionKey());
        domain.setAssignmentTopicId(dto.getAssignmentTopicId());
		if (Integer.valueOf(2).equals(dto.getTestType()) || Integer.valueOf(4).equals(dto.getTestType()) || Integer.valueOf(6).equals(dto.getTestType()) || Integer.valueOf(7).equals(dto.getTestType())) {
			String sessionMode = dto.getAssignmentTaskId() != null ? "SERIOUS"
					: ("STUDY".equalsIgnoreCase(dto.getIeltsSessionMode()) ? "STUDY" : "SERIOUS");
			Integer activeSeconds = dto.getActiveDurationSeconds() == null ? 0 : dto.getActiveDurationSeconds();
			if (activeSeconds < 0 || activeSeconds > 604800) {
				throw new IllegalArgumentException("Thời gian làm bài IELTS không hợp lệ.");
			}
			String learningState = dto.getIeltsLearningState();
			if (learningState != null && learningState.length() > 2000000) {
				throw new IllegalArgumentException("Dữ liệu ghi chú của bài IELTS quá lớn.");
			}
			// Summary DTOs omit the annotation payload. Editing a result from such
			// a DTO must not erase the snapshot captured when the student submitted.
			if (newResult || dto.getIeltsSessionMode() != null) { domain.setIeltsSessionMode(sessionMode); }
			if (newResult || dto.getActiveDurationSeconds() != null) { domain.setActiveDurationSeconds(activeSeconds); }
			if (newResult || learningState != null) { domain.setIeltsLearningState(learningState); }
		}
		domain.setResultStatus(Integer.valueOf(1).equals(dto.getTestType())
                ? (passedDailyVocab ? "SUCCESS" : "FAILED")
                : Integer.valueOf(3).equals(dto.getTestType())
                    ? (passedDailyListening ? "SUCCESS" : "FAILED")
					: Integer.valueOf(7).equals(dto.getTestType())
						? (passedComprehensive ? "SUCCESS" : "FAILED")
						: null);
		domain.setNumberOfWords(dto.getNumberOfWords());
		domain.setTestTakerPerformance(dto.getTestTakerPerformance());
		if(dto.getQuestionAnswerTestResult() !=null && dto.getQuestionAnswerTestResult().size()>0) {
			HashSet<QuestionAnswerTestResult> childrens = new HashSet<QuestionAnswerTestResult>();
			for(QuestionAnswerTestResultDto q:dto.getQuestionAnswerTestResult()) {
				QuestionAnswerTestResult children = null;
				if(q.getId()!=null) {
					children= questionAnswerTestResultRepository.getOne(q.getId());
				}
				if(children == null) {
					children = new QuestionAnswerTestResult();
					children.setCreateDate(currentDate);
					children.setCreatedBy(currentUserName);
				}
				children.setTestResult(domain);
				if (resultTopics != null && !Integer.valueOf(1).equals(dto.getTestType())
						&& q.getQuestionAnswer() != null && q.getQuestionAnswer().getId() != null) {
					QuestionAnswer answer = questionAnswerRepository.findOne(q.getQuestionAnswer().getId());
					if (answer != null) { addQuestionTopics(answer.getQuestion(), domain.getTopics()); }
				}
				
				if(q.getQuestionAnswer() != null && q.getQuestionAnswer().getId() != null) {
					children.setQuestionAnswer(questionAnswerRepository.getOne(q.getQuestionAnswer().getId()));
				}
				
				children.setOrdinalNumber(q.getOrdinalNumber());
				children.setClientAnswer(q.getClientAnswer());
				
				childrens.add(children);
			}
			if(domain.getQuestionAnswerTestResult()!=null) {
				domain.getQuestionAnswerTestResult().clear();
				domain.getQuestionAnswerTestResult().addAll(childrens);
			}else {
				domain.setQuestionAnswerTestResult(childrens);
			}
		}else if(dto.getQuestionAnswerTestResult()==null || dto.getQuestionAnswerTestResult().size()<=0) {
			if(domain.getQuestionAnswerTestResult() != null && domain.getQuestionAnswerTestResult().size() > 0) {
				domain.getQuestionAnswerTestResult().clear();
			}
		}
		if (Integer.valueOf(2).equals(dto.getTestType()) || Integer.valueOf(4).equals(dto.getTestType())
				|| Integer.valueOf(6).equals(dto.getTestType())) {
			Set<QuestionAnswerTestResult> submitted = domain.getQuestionAnswerTestResult();
			if (Integer.valueOf(6).equals(dto.getTestType())) { ComprehensiveFindMistakes.alignResponses(submitted); }
			if (IeltsNumberedAnswers.supports(domain.getTestType()) && submitted != null) {
				List<QuestionAnswerTestResult> rows = IeltsNumberedAnswers.scoringRows(domain);
				if (rows.size() != submitted.size()) {
					submitted.clear();
					submitted.addAll(rows);
				}
			}
			boolean passedObjectiveQuestions = passedIeltsObjectiveThreshold(domain.getQuestionAnswerTestResult());
			if (Integer.valueOf(6).equals(dto.getTestType())) {
				passedObjectiveQuestions = passedComprehensive && (comprehensiveSection!=null
                    ? passedComprehensiveSectionObjective(domain.getQuestionAnswerTestResult())
                    : passedObjectiveQuestions && passedComprehensiveListening(dto.getSourceQuestionId(), domain.getQuestionAnswerTestResult()));
			}
			domain.setResultStatus(passedObjectiveQuestions ? "SUCCESS" : "FAILED");
		}
		
		
		domain = testResultRepository.save(domain);

		/* Chỉ kết quả Daily Vocab đạt mới cộng kinh nghiệm; mỗi lượt chỉ cộng một lần. */
		if(newResult && domain.getTestType() != null && domain.getTestType() == 1
				&& passedDailyVocab
				&& domain.getVocabularyExperienceAwardedWords() == 0
				&& domain.getNumberOfWords() != null && domain.getNumberOfWords() > 0
				&& domain.getUser() != null) {
			int awardedWords = domain.getNumberOfWords();
			domain.getUser().addDailyVocabularyWords(awardedWords);
			userRepository.save(domain.getUser());
			domain.setVocabularyExperienceAwardedWords(awardedWords);
			domain = testResultRepository.save(domain);
		}
		
		return new TestResultDto(domain);
	}

    private ComprehensiveAssignmentSectionDto prepareComprehensiveSectionSubmission(TestResultDto dto,User actor) {
        if(!Integer.valueOf(6).equals(dto.getTestType())){if(dto.getAssignmentSectionKey()!=null)throw new IllegalArgumentException("Mã phần chỉ dùng cho bài Tổng hợp được giao.");return null;}
        EnrolmentClassScheduleTask task=dto.getAssignmentTaskId()==null?null:scheduleTaskRepository.findOne(dto.getAssignmentTaskId());
        List<ComprehensiveAssignmentSectionDto> sections=ComprehensiveAssignmentSections.read(task);
        if(sections.isEmpty()){if(dto.getAssignmentSectionKey()!=null)throw new IllegalArgumentException("Task này không có phần bài được yêu cầu.");return null;}
        ComprehensiveAssignmentSectionDto section=ComprehensiveAssignmentSections.find(task,dto.getAssignmentSectionKey());
        if(section==null||!"COMPREHENSIVE".equals(task.getActivityType())||task.getIeltsTest()==null||!task.getIeltsTest().getId().equals(dto.getSourceQuestionId()))throw new IllegalArgumentException("Phần bài không khớp với task và đề được giao.");
        if(!belongsToAssignedClass(actor,task))throw new AccessDeniedException("Bạn không được nộp phần bài được giao của lớp này.");
        Question source=questionRepository.findOne(dto.getSourceQuestionId());ComprehensiveAssignmentSections.validateAgainstSource(source,sections);
        java.util.Map<Long,Question> selected=new java.util.LinkedHashMap<Long,Question>();java.util.Map<Integer,Question> byOrdinal=new java.util.HashMap<Integer,Question>();
        for(Question passage:source.getSubQuestions())for(Question pack:passage.getSubQuestions())for(Question question:pack.getSubQuestions())if(section.getQuestionIds().contains(question.getId())){
            selected.put(question.getId(),question);if(question.getOrdinalNumber()==null||byOrdinal.put(question.getOrdinalNumber(),question)!=null)throw new IllegalArgumentException("Số thứ tự câu hỏi trong đề bị thiếu hoặc trùng.");}
        List<QuestionAnswerTestResultDto> answers=dto.getQuestionAnswerTestResult()==null?new ArrayList<QuestionAnswerTestResultDto>():new ArrayList<QuestionAnswerTestResultDto>(dto.getQuestionAnswerTestResult());Set<Long> seen=new HashSet<Long>();
        for(QuestionAnswerTestResultDto response:answers){
            if(response==null)throw new IllegalArgumentException("Câu trả lời trong phần bài không hợp lệ.");
            QuestionAnswer configured=response.getQuestionAnswer()==null||response.getQuestionAnswer().getId()==null?null:questionAnswerRepository.findOne(response.getQuestionAnswer().getId());
            Question question=response.getOrdinalNumber()==null?null:byOrdinal.get(response.getOrdinalNumber());
            if(question==null&&configured!=null&&configured.getQuestion()!=null)question=selected.get(configured.getQuestion().getId());
            if(question==null||!seen.add(question.getId()))throw new IllegalArgumentException("Kết quả chứa câu ngoài phần được giao hoặc một câu bị gửi trùng.");
            if(configured!=null&&!question.getId().equals(configured.getQuestion()==null?null:configured.getQuestion().getId())){
                Question actual=configured.getQuestion();Integer type=question.getParent()==null?null:question.getParent().getType();
                boolean shared=type!=null&&Arrays.asList(4,5,7,8,9,10,12,13,14,15).contains(type)&&actual!=null&&actual.getParent()!=null&&question.getParent()!=null&&java.util.Objects.equals(actual.getParent().getId(),question.getParent().getId())&&selected.containsKey(actual.getId());
                if(!shared)throw new IllegalArgumentException("Đáp án không thuộc câu hỏi trong phần được giao.");
                configured=sectionSharedAnswer(question,configured,type);QuestionAnswerDto own=new QuestionAnswerDto();own.setId(configured.getId());response.setQuestionAnswer(own);
            }
            if(configured==null){if(response.getQuestionAnswer()!=null&&response.getQuestionAnswer().getId()!=null)throw new IllegalArgumentException("Đáp án không còn tồn tại.");response.setQuestionAnswer(sectionAnswerReference(question));response.setClientAnswer("");}
            response.setOrdinalNumber(question.getOrdinalNumber());response.setId(null);
        }
        // Missing answers are saved as wrong, so 43 answered-correct questions in
        // a 50-question section mean 86%, never a misleading 100% of sent rows.
        for(Question question:selected.values())if(!seen.contains(question.getId())){QuestionAnswerTestResultDto blank=new QuestionAnswerTestResultDto();blank.setQuestionAnswer(sectionAnswerReference(question));blank.setOrdinalNumber(question.getOrdinalNumber());blank.setClientAnswer("");answers.add(blank);}
        dto.setQuestionAnswerTestResult(answers);return section;
    }
    private QuestionAnswerDto sectionAnswerReference(Question question) {
        QuestionAnswer chosen=null;
        if(question.getQuestionAnswers()!=null)for(QuestionAnswer option:question.getQuestionAnswers())if(option!=null&&option.getId()!=null){if(chosen==null)chosen=option;if(ComprehensiveListeningScore.isResponse(option)){chosen=option;break;}}
        if(chosen==null)throw new IllegalArgumentException("Một câu hỏi trong phần chưa có đáp án được cấu hình. Hãy báo giáo viên kiểm tra đề.");
        QuestionAnswerDto ref=new QuestionAnswerDto();ref.setId(chosen.getId());return ref;
    }
    private QuestionAnswer sectionSharedAnswer(Question target,QuestionAnswer selected,Integer type) {
        QuestionAnswer matching=null;
        for(QuestionAnswer option:target.getQuestionAnswers()){
            if(Integer.valueOf(4).equals(type)||Integer.valueOf(8).equals(type)){if(option.isCorrect())return option;if(matching==null)matching=option;continue;}
            String wanted=selected.getAnswer()==null?null:selected.getAnswer().getAnswer(),actual=option.getAnswer()==null?null:option.getAnswer().getAnswer();
            if(java.util.Objects.equals(wanted,actual)&&java.util.Objects.equals(selected.getOrdinalNumber(),option.getOrdinalNumber()))return option;
            if(java.util.Objects.equals(wanted,actual))matching=option;
        }
        if(matching==null)throw new IllegalArgumentException("Đề thiếu lựa chọn tương ứng ở một câu trong nhóm. Hãy báo giáo viên kiểm tra đề; bài làm vẫn được giữ.");return matching;
    }
    private boolean passedComprehensiveSectionObjective(Set<QuestionAnswerTestResult> answers) {
        int total=0,correct=0;
        for(QuestionAnswerTestResult response:answers){QuestionAnswer configured=response.getQuestionAnswer();Integer type=configured==null||configured.getQuestion()==null||configured.getQuestion().getParent()==null?null:configured.getQuestion().getParent().getType();
            if(Integer.valueOf(16).equals(type)||Integer.valueOf(17).equals(type))continue;
            boolean passed=Boolean.TRUE.equals(new QuestionAnswerTestResultDto(response).getIsCorrectTestResultDetail());
            if(ComprehensiveListeningScore.isResponse(configured)){if(!passed)return false;continue;}total++;if(passed)correct++;
        }return total==0||correct*100D/total>=85D;
    }

    private Topic resolveAssignedVocabularyTopic(EnrolmentClassScheduleTask task, Long selectedTopicId) {
        List<Topic> topics = task.getTopics();
        if (selectedTopicId == null && topics.size() > 1) {
            throw new IllegalArgumentException("Hãy xác định Topic đã làm trong task Daily Vocab.");
        }
        if (selectedTopicId == null) { return topics.isEmpty() ? null : topics.get(0); }
        for (Topic topic : topics) { if (selectedTopicId.equals(topic.getId())) { return topic; } }
        throw new IllegalArgumentException("Topic đã làm không thuộc task Daily Vocab được giao.");
    }

    private boolean belongsToAssignedClass(User student, EnrolmentClassScheduleTask task) {
        if (student == null || student.getId() == null || task.getScheduleDay() == null
                || task.getScheduleDay().getEnrolmentClass() == null) { return false; }
        User currentMembership = userRepository.findById(student.getId());
        if (currentMembership == null) { return false; }
        // Authentication may retain an older class list; resolve current membership from storage.
        manager.refresh(currentMembership);
        student = currentMembership;
        Long assignedClassId = task.getScheduleDay().getEnrolmentClass().getId();
        Set<Long> direct = new LinkedHashSet<Long>();
        if (student.getEnrollmentClassIds() != null) { direct.addAll(student.getEnrollmentClassIds()); }
        if (student.getPerson() != null && student.getPerson().getEnrollmentClassId() != null) {
            direct.add(student.getPerson().getEnrollmentClassId().longValue());
        }
        for (Long classId : direct) {
            EnrolmentClass current = classId == null ? null : enrolmentClassRepository.findOne(classId);
            Set<Long> visited = new HashSet<Long>();
            while (current != null && current.getId() != null && visited.add(current.getId())) {
                if (current.getId().equals(assignedClassId)) { return true; }
                current = current.getParent();
            }
        }
        return false;
    }

	private boolean passedIeltsObjectiveThreshold(Set<QuestionAnswerTestResult> answers) {
		if (answers == null || answers.isEmpty()) { return false; }
		int total = 0;
		int correct = 0;
		boolean listeningFound = false;
		for (QuestionAnswerTestResult answer : answers) {
			QuestionAnswer selected = answer == null ? null : answer.getQuestionAnswer();
			Question question = selected == null ? null : selected.getQuestion();
			Integer packageType = question == null || question.getParent() == null
					? null : question.getParent().getType();
			if (Integer.valueOf(16).equals(packageType) || Integer.valueOf(17).equals(packageType)) { continue; }
			if (ComprehensiveListeningScore.isResponse(selected)) {
				listeningFound = true;
				if (!Boolean.TRUE.equals(new QuestionAnswerTestResultDto(answer).getIsCorrectTestResultDetail())) { return false; }
				continue;
			}
			total++;
			if (Boolean.TRUE.equals(new QuestionAnswerTestResultDto(answer).getIsCorrectTestResultDetail())) { correct++; }
		}
		return total > 0 ? IeltsNumberedAnswers.passes(correct, total) : listeningFound;
	}

	private boolean passedComprehensiveListening(Long sourceId, Set<QuestionAnswerTestResult> answers) {
		Question source = sourceId == null ? null : questionRepository.findOne(sourceId);
		if (source == null || !"COMPREHENSIVE".equals(source.getTestFormat())) { return false; }
		if (source.getSubQuestions() == null) { return true; }
		for (Question part : source.getSubQuestions()) {
			if (part == null || part.getSubQuestions() == null) { continue; }
			for (Question pack : part.getSubQuestions()) {
				if (pack == null || pack.getType() != 18 || pack.getSubQuestions() == null) { continue; }
				for (Question question : pack.getSubQuestions()) {
					if (question == null || question.getQuestionAnswers() == null) { continue; }
					for (QuestionAnswer slot : question.getQuestionAnswers()) {
						if (!ComprehensiveListeningScore.isResponse(slot)) { continue; }
						int matches = 0;
						if (answers != null) {
							for (QuestionAnswerTestResult answer : answers) {
								if (answer != null && answer.getQuestionAnswer() != null && slot.getId() != null
										&& slot.getId().equals(answer.getQuestionAnswer().getId())) {
									matches++;
									if (!Boolean.TRUE.equals(new QuestionAnswerTestResultDto(answer).getIsCorrectTestResultDetail())) { return false; }
								}
							}
						}
						if (matches != 1) { return false; }
					}
				}
			}
		}
		return true;
	}

    private boolean supportsAttemptKey(Integer testType) {
        return Arrays.asList(1, 2, 3, 4, 6, 7).contains(testType);
    }

    private TestResult findRetryAttempt(TestResultDto dto,User actor) {
        if(dto.getClientAttemptKey()==null)return null; // Older clients remain compatible.
        if (!supportsAttemptKey(dto.getTestType())
                || !dto.getClientAttemptKey().matches("[a-f0-9]{32}"))
            throw new IllegalArgumentException("Mã lượt làm không hợp lệ.");
        if(actor==null||actor.getId()==null)throw new AccessDeniedException("Cần đăng nhập để lưu kết quả.");
        if(dto.getUser()!=null&&dto.getUser().getId()!=null&&!actor.getId().equals(dto.getUser().getId()))
            throw new AccessDeniedException("Lượt làm này thuộc tài khoản khác.");
        // Serialize keyed submissions for one student across all application instances.
        // The transaction holds this row lock through both result persistence and XP updates.
        User lockedUser = manager.find(User.class, actor.getId(), LockModeType.PESSIMISTIC_WRITE);
        if (lockedUser == null) { throw new AccessDeniedException("Không tìm thấy tài khoản lưu kết quả."); }
        // An authentication/OpenEntityManagerInView load may have cached an older XP balance.
        manager.refresh(lockedUser, LockModeType.PESSIMISTIC_WRITE);
        List<TestResult> previous = testResultRepository.findAttemptsForRetry(actor.getId(), dto.getClientAttemptKey(), dto.getTestType());
        if (previous == null || previous.isEmpty()) { return null; }
        TestResult first = previous.get(0);
        if(!java.util.Objects.equals(first.getAssignmentSectionKey(),dto.getAssignmentSectionKey()))throw new IllegalArgumentException("Mã lượt đã được dùng cho một phần bài khác. Hãy mở lại đúng phần bài.");
        for (int index = 1; index < previous.size(); index++) {
            if (!sameRetryEvidence(first, previous.get(index))) {
                throw new IllegalStateException("Mã lượt làm có các kết quả cũ không đồng nhất. Cần kiểm tra lịch sử trước khi xác nhận lưu.");
            }
        }
        // Existing duplicate history is left intact; an identical retry acknowledges its first saved row.
        return first;
    }
    private String retryOutcome(TestResult result) {
        return Integer.valueOf(1).equals(result.getTestType()) && result.getResultStatus() == null
                ? "SUCCESS" : result.getResultStatus();
    }
    private Set<Long> retryTopicIds(TestResult result) {
        Set<Long> ids = new HashSet<Long>();
        if (result.getTopics() != null) { for (Topic topic : result.getTopics()) { ids.add(topic.getId()); } }
        return ids;
    }
    private boolean sameRetryEvidence(TestResult first, TestResult copy) {
        return java.util.Objects.equals(first.getSourceQuestionId(), copy.getSourceQuestionId())
                && java.util.Objects.equals(first.getAssignmentTaskId(), copy.getAssignmentTaskId())
                && java.util.Objects.equals(first.getAssignmentSectionKey(), copy.getAssignmentSectionKey())
                && java.util.Objects.equals(first.getAssignmentTopicId(), copy.getAssignmentTopicId())
                && new java.util.HashSet<Integer>(first.getCompletedParts()).equals(new java.util.HashSet<Integer>(copy.getCompletedParts()))
                && retryTopicIds(first).equals(retryTopicIds(copy))
                && java.util.Objects.equals(retryOutcome(first), retryOutcome(copy))
                && java.util.Objects.equals(first.getNumberOfWords(), copy.getNumberOfWords())
                && first.getVocabularyExperienceAwardedWords() == copy.getVocabularyExperienceAwardedWords();
    }

	@Override
	@Transactional(rollbackFor = Exception.class)
	public boolean deleteObject(Long id) {
		if (id == null) { return false; }
		TestResult domain = testResultRepository.findOne(id);
		if (domain == null) { return false; }
		if (!canDeleteTestResult(getCurrentUser(), domain)) {
			throw new AccessDeniedException("Bạn không có quyền xóa kết quả này.");
		}
		deleteTestResult(domain);
		return true;
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public int deleteObjects(List<Long> ids) {
		if (ids == null || ids.isEmpty()) { return 0; }
		Set<Long> uniqueIds = new LinkedHashSet<Long>();
		for (Long id : ids) {
			if (id != null) { uniqueIds.add(id); }
		}
		if (uniqueIds.size() > 500) {
			throw new IllegalArgumentException("Mỗi lần chỉ được xóa tối đa 500 kết quả.");
		}

		User currentUser = getCurrentUser();
		List<TestResult> results = new ArrayList<TestResult>();
		for (Long id : uniqueIds) {
			TestResult domain = testResultRepository.findOne(id);
			if (domain == null) { continue; }
			if (!canDeleteTestResult(currentUser, domain)) {
				throw new AccessDeniedException("Bạn không có quyền xóa một hoặc nhiều kết quả đã chọn.");
			}
			results.add(domain);
		}
		for (TestResult domain : results) { deleteTestResult(domain); }
		return results.size();
	}

	private void deleteTestResult(TestResult domain) {
		domain.setUser(null);
		testResultRepository.delete(domain);
	}

	private User currentAuthenticatedUser() {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || authentication.getName() == null) {
			throw new AccessDeniedException("Cần đăng nhập để lưu tiến độ học tập.");
		}
		User user = userRepository.findByUsername(authentication.getName());
		if (user == null || user.getId() == null) {
			throw new AccessDeniedException("Không tìm thấy tài khoản đang đăng nhập.");
		}
		return user;
	}

	@Override
	@Transactional(readOnly = true)
	public List<LearningDraftDto> getLearningDrafts() {
		User user = currentAuthenticatedUser();
		List<LearningDraftDto> result = new ArrayList<LearningDraftDto>();
		for (LearningDraft draft : learningDraftRepository.findByUser_IdOrderBySavedAtDesc(user.getId())) {
			result.add(new LearningDraftDto(draft));
		}
		LearningDraftReceipts.attach(manager, user.getId(), result);
		return result;
	}

	@Override
	@Transactional(readOnly = true)
	public List<LearningDraftDto> getAssignmentDrafts(Long taskId) {
		User user = currentAuthenticatedUser();
		if (taskId == null || taskId <= 0) throw new IllegalArgumentException("Mã nhiệm vụ không hợp lệ.");
		// Match an entire task segment, including old keys ending at :task:N and per-attempt keys.
		// Filter before reading the large payloads. Submission receipts are only used by reminders.
		String task = "%:task:" + taskId;
		return manager.createQuery("select new com.globits.richy.dto.LearningDraftDto(d) from LearningDraft d "
				+ "where d.user.id = :user and d.draftType = 'IELTS' "
				+ "and (d.draftKey like :suffix or d.draftKey like :segment) order by d.savedAt desc", LearningDraftDto.class)
				.setParameter("user", user.getId()).setParameter("suffix", task)
				.setParameter("segment", task + ":%").getResultList();
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public LearningDraftDto saveLearningDraft(LearningDraftDto dto) {
		User user = currentAuthenticatedUser();
		if (dto == null || dto.getDraftKey() == null || dto.getDraftKey().trim().isEmpty()
				|| dto.getDraftType() == null || dto.getDraftType().trim().isEmpty()
				|| dto.getPayload() == null || dto.getPayload().trim().isEmpty()) {
			throw new IllegalArgumentException("Bản nháp học tập không hợp lệ.");
		}
		String draftKey = dto.getDraftKey().trim();
		String draftType = dto.getDraftType().trim().toUpperCase();
		String title = dto.getTitle() == null ? null : dto.getTitle().trim();
		if (draftKey.length() > 300 || draftType.length() > 40
				|| (title != null && title.length() > 500) || dto.getPayload().length() > 10000000) {
			throw new IllegalArgumentException("Bản nháp học tập vượt quá giới hạn cho phép.");
		}

		LearningDraft draft = learningDraftRepository.findByUser_IdAndDraftKey(user.getId(), draftKey);
		LocalDateTime now = LocalDateTime.now();
		if (draft == null) {
			draft = new LearningDraft();
			draft.setUser(user);
			draft.setDraftKey(draftKey);
			draft.setCreateDate(now);
			draft.setCreatedBy(user.getUsername());
		}
		draft.setDraftType(draftType);
		draft.setTitle(title);
		draft.setPayload(dto.getPayload());
		draft.setSavedAt(System.currentTimeMillis());
		draft.setModifyDate(now);
		draft.setModifiedBy(user.getUsername());
		return new LearningDraftDto(learningDraftRepository.save(draft));
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public boolean deleteLearningDraft(LearningDraftDto dto) {
		User user = currentAuthenticatedUser();
		if (dto == null || dto.getDraftKey() == null || dto.getDraftKey().trim().isEmpty()) {
			return false;
		}
		LearningDraft draft = learningDraftRepository.findByUser_IdAndDraftKey(user.getId(), dto.getDraftKey().trim());
		if (draft == null) { return true; }
		learningDraftRepository.delete(draft);
		return true;
	}
}
