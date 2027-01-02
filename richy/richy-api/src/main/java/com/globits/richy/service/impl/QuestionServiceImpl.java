package com.globits.richy.service.impl;

import java.math.BigInteger;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.persistence.EntityManager;
import javax.persistence.LockModeType;
import javax.persistence.Query;
import javax.persistence.TypedQuery;

import org.joda.time.LocalDateTime;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.globits.richy.test;
import com.globits.richy.question.ComprehensiveFindMistakes;
import com.globits.richy.question.ComprehensiveFindMistakes.StudyReview;
import com.globits.richy.question.VocabularyPolicy;
import com.globits.richy.domain.Answer;
import com.globits.richy.domain.CategoryQuestion;
import com.globits.richy.domain.Question;
import com.globits.richy.domain.QuestionAnswer;
import com.globits.richy.domain.QuestionTopic;
import com.globits.richy.domain.QuestionType;
import com.globits.richy.domain.Topic;
import com.globits.richy.dto.QuestionAnswerDto;
import com.globits.richy.dto.QuestionDto;
import com.globits.richy.dto.VocabularyExportRowDto;
import com.globits.richy.dto.QuestionForGamesDto;
import com.globits.richy.dto.QuestionForTestsDto;
import com.globits.richy.dto.QuestionOnlyQuestionDto;
import com.globits.richy.dto.QuestionLevelDto;
import com.globits.richy.dto.QuestionTopicDto;
import com.globits.richy.dto.QuestionTypeDto;
import com.globits.richy.dto.QuestionUserDto;
import com.globits.richy.dto.QuizDto;
import com.globits.richy.dto.ShoesSizesDto;
import com.globits.richy.dto.TopicDto;
import com.globits.richy.dto.VocabularyBulkActionDto;
import com.globits.richy.dto.ShoesDto.sortByImageOrdinalNumber;
import com.globits.richy.repository.AnswerRepository;
import com.globits.richy.repository.CategoryQuestionRepository;
import com.globits.richy.repository.CategoryRepository;
import com.globits.richy.repository.QuestionAnswerRepository;
import com.globits.richy.repository.QuestionRepository;
import com.globits.richy.repository.QuestionTopicRepository;
import com.globits.richy.repository.QuestionTypeRepository;
import com.globits.richy.repository.TopicRepository;
import com.globits.richy.service.CategoryQuestionService;
import com.globits.richy.service.QuestionService;
import com.globits.security.domain.User;
import com.globits.security.dto.UserDto;
import com.globits.security.repository.UserRepository;

@Service
public class QuestionServiceImpl implements QuestionService {
	private static final Set<String> CEFR_LEVELS = new HashSet<String>();
	private static final Pattern TEST_TITLE_PART = Pattern.compile("([0-9]+)|[^0-9]+");
	static {
		Collections.addAll(CEFR_LEVELS, "A1", "A2", "B1", "B2", "C1", "C2");
	}
	@Autowired
	EntityManager manager;
	@Autowired
	CategoryQuestionRepository categoryQuestionRepository;
	@Autowired
	CategoryRepository categoryRepository;
	@Autowired
	QuestionRepository questionRepository;
	@Autowired
	com.globits.richy.repository.TestFolderRepository testFolderRepository;
	@Autowired
	TestFolderServiceImpl testFolderService;
	@Autowired
	QuestionTypeRepository questionTypeRepository;
	@Autowired
	QuestionAnswerRepository questionAnswerRepository;
	@Autowired
	QuestionTopicRepository questionTopicRepository;
	@Autowired
	AnswerRepository answerRepository;
	@Autowired
	TopicRepository topicRepository;
	@Autowired
	UserRepository userRepository;
	
	private static final int MAX_QUESTION_ANSWERS = 30;

	@Override
	public Page<QuestionDto> getPageObject(QuestionDto searchDto, int pageIndex, int pageSize) {
		if (pageIndex > 0)
			pageIndex = pageIndex - 1;
		else
			pageIndex = 0;
		Pageable pageable = new PageRequest(pageIndex, pageSize);

		String textSearch = searchDto.getTextSearch();

		String sql = "select new com.globits.richy.dto.QuestionDto(s) from Question s where (1=1) ";
		String sqlCount = "select count(s.id) from Question s where (1=1) ";
		String whereClause = "";
		
		if(searchDto.getUserId() != null) {
			whereClause += " and s.user.id = :userId ";
		}
		List<Long> ids = new ArrayList<Long>();
		
		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return null;
				}
				
			}
			
		}

		QuestionType questionType = null;
		if(searchDto.getQuestionType() != null && searchDto.getQuestionType().getId() !=null) {
			questionType = questionTypeRepository.getOne(searchDto.getQuestionType().getId());
			if(questionType != null && questionType.getId() != null) {
				whereClause += " and (s.questionType.id =:questionTypeId) ";
			}
		}
		
		if (searchDto.getStatus() == 4) {
			whereClause += "and (s.status = 4) ";
		} else if(searchDto.getStatus() == 5) {
			whereClause += "and (s.status = 5) ";
		} else {
			whereClause += "and (s.status != 5) "; //bỏ listening
		}
		
		if(searchDto.getWebsite() != null) {
			whereClause += " and (s.website = :website) ";
		}

		if (textSearch != null && textSearch.length() > 0) {
			if(searchDto.isFindExactWord()) {
				whereClause += " and (s.question = :textSearch ) ";	
			}else {
				whereClause += " and (s.question like :textSearch "
						+ " or s.author like :textSearch "
						+ " or s.motherTongue like :textSearch )";	
			}
		}
		
		whereClause += "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper) ";

		sql += whereClause;
		sqlCount += whereClause;
		
		sql += " order by s.ordinalNumber, s.createDate DESC ";
		
		Query q = manager.createQuery(sql, QuestionDto.class);
		Query qCount = manager.createQuery(sqlCount);
		
		Long numberOfWords = (long) 0;
		if(searchDto.getUserId() != null) {
			String sqlCountAll = "select count(s.id) from Question s where (1=1)  and s.user.id = :userId  ";
			Query qCountAll = manager.createQuery(sqlCountAll);
			qCountAll.setParameter("userId", searchDto.getUserId());
			numberOfWords = (Long) qCountAll.getSingleResult();
		}

		if (textSearch != null && textSearch.length() > 0) {
			if(searchDto.isFindExactWord()) {
				q.setParameter("textSearch", textSearch );
				qCount.setParameter("textSearch", textSearch );
			}else {
				q.setParameter("textSearch", '%' + textSearch + '%');
				qCount.setParameter("textSearch", '%' + textSearch + '%');	
			}
			
		}
		
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
			qCount.setParameter("ids", ids);
		}

		if(questionType != null && questionType.getId() != null) {
			q.setParameter("questionTypeId", questionType.getId());
			qCount.setParameter("questionTypeId", questionType.getId());
		}
		
		q.setParameter("lower", searchDto.getLower());
		qCount.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		qCount.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
			qCount.setParameter("userId", searchDto.getUserId());
//			qCountAll.setParameter("userId", searchDto.getUserId());
		}
		
//		if (searchDto.getStatus() ) {
//			q.setParameter("status", searchDto.getStatus());
//			qCount.setParameter("status", searchDto.getStatus());
//		}
		
		if(searchDto.getWebsite() != null) {
			q.setParameter("website",searchDto.getWebsite());
			qCount.setParameter("website",searchDto.getWebsite());
		}
		
		q.setFirstResult((pageIndex) * pageSize);
		q.setMaxResults(pageSize);

		Long numberResult = (Long) qCount.getSingleResult();
//		Long numberOfWords = (Long) qCountAll.getSingleResult();
		
//		List<QuestionDto> listQuestionDto = new ArrayList<QuestionDto>();
//		List<Question> listQuestion = q.getResultList();
//		
//		if(q.getResultList() != null && q.getResultList().size() > 0 ) {
//			for (Question domain : listQuestion) {
//				listQuestionDto.add(new QuestionDto(domain));
//			}
//		}
		
		List<QuestionDto> list = q.getResultList();
		
		if(list != null && list.size() > 0) {
			list.get(0).setNumberOfWords(numberOfWords);
		}
		
		for(QuestionDto dto : list) {
			searchDto.setId(dto.getId());
			List<QuestionDto> questions = getListRandomQuestion(searchDto);
			if(questions != null && questions.size() > 0) {
				for(QuestionDto randomQuestion : questions) {
					dto.getQuestions().add(randomQuestion);
				}
				
			}
			
		}
		

		Page<QuestionDto> page = new PageImpl<QuestionDto>(list, pageable, numberResult);
		return page;
	}
	
	@Override
	public Page<QuestionForGamesDto> getPageObjectForGames(QuestionDto searchDto, int pageIndex, int pageSize) {
		return getPageObjectForGames(searchDto, pageIndex, pageSize, false);
	}

	@Override
	public Page<QuestionForGamesDto> getPageObjectForDailyVocab(QuestionDto searchDto, int pageIndex, int pageSize) {
		return getPageObjectForGames(searchDto, pageIndex, pageSize, true);
	}

	private Page<QuestionForGamesDto> getPageObjectForGames(
			QuestionDto searchDto, int pageIndex, int pageSize, boolean filterByStudentVocabularyLevel) {
		if (pageIndex > 0)
			pageIndex = pageIndex - 1;
		else
			pageIndex = 0;
		Pageable pageable = new PageRequest(pageIndex, pageSize);

		String textSearch = searchDto.getTextSearch();

		String sql = "select new com.globits.richy.dto.QuestionForGamesDto(s) from Question s where (1=1) ";
		String sqlCount = "select count(s.id) from Question s where (1=1) ";
		String whereClause = "";
		
		if(searchDto.getUserId() != null) {
			whereClause += " and s.user.id = :userId ";
		}

		List<String> allowedVocabularyLevels = Collections.emptyList();
		if (filterByStudentVocabularyLevel) {
			allowedVocabularyLevels = getAllowedVocabularyLevelsForCurrentUser();
			if (!allowedVocabularyLevels.isEmpty()) {
				whereClause += " and s.level in :allowedVocabularyLevels ";
			}
		}
		List<Long> ids = new ArrayList<Long>();
		
		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return null;
				}
				
			}
			
		}

		QuestionType questionType = null;
		if(searchDto.getQuestionType() != null && searchDto.getQuestionType().getId() !=null) {
			questionType = questionTypeRepository.getOne(searchDto.getQuestionType().getId());
			if(questionType != null && questionType.getId() != null) {
				whereClause += " and (s.questionType.id =:questionTypeId) ";
			}
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		if(searchDto.getWebsite() != null) {
			whereClause += " and (s.website = :website) ";
		}
		
		
		if (textSearch != null && textSearch.length() > 0) {
			if(searchDto.isFindExactWord()) {
				whereClause += " and (s.question = :textSearch ) ";	
			}else {
				whereClause += " and (s.question like :textSearch "
						+ " or s.author like :textSearch "
						+ " or s.motherTongue like :textSearch )";	
			}
		}
		
		whereClause += "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper) ";

		sql += whereClause;
		sqlCount += whereClause;
		
		sql += " order by s.ordinalNumber, s.createDate DESC ";
		
		Query q = manager.createQuery(sql, QuestionForGamesDto.class);
		Query qCount = manager.createQuery(sqlCount);
		
		Long numberOfWords = (long) 0;
		if(searchDto.getUserId() != null) {
			String sqlCountAll = "select count(s.id) from Question s where (1=1)  and s.user.id = :userId  ";
			Query qCountAll = manager.createQuery(sqlCountAll);
			qCountAll.setParameter("userId", searchDto.getUserId());
			numberOfWords = (Long) qCountAll.getSingleResult();
		}

		if (textSearch != null && textSearch.length() > 0) {
			if(searchDto.isFindExactWord()) {
				q.setParameter("textSearch", textSearch );
				qCount.setParameter("textSearch", textSearch );
			}else {
				q.setParameter("textSearch", '%' + textSearch + '%');
				qCount.setParameter("textSearch", '%' + textSearch + '%');	
			}
			
		}
		
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
			qCount.setParameter("ids", ids);
		}

		if(questionType != null && questionType.getId() != null) {
			q.setParameter("questionTypeId", questionType.getId());
			qCount.setParameter("questionTypeId", questionType.getId());
		}
		
		q.setParameter("lower", searchDto.getLower());
		qCount.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		qCount.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
			qCount.setParameter("userId", searchDto.getUserId());
//			qCountAll.setParameter("userId", searchDto.getUserId());
		}

		if (!allowedVocabularyLevels.isEmpty()) {
			q.setParameter("allowedVocabularyLevels", allowedVocabularyLevels);
			qCount.setParameter("allowedVocabularyLevels", allowedVocabularyLevels);
		}
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
			qCount.setParameter("status", searchDto.getStatus());
		}
		
		if(searchDto.getWebsite() != null) {
			q.setParameter("website",searchDto.getWebsite());
			qCount.setParameter("website",searchDto.getWebsite());
		}
		
		q.setFirstResult((pageIndex) * pageSize);
		q.setMaxResults(pageSize);

		Long numberResult = (Long) qCount.getSingleResult();
//		Long numberOfWords = (Long) qCountAll.getSingleResult();
		
//		List<QuestionDto> listQuestionDto = new ArrayList<QuestionDto>();
//		List<Question> listQuestion = q.getResultList();
//		
//		if(q.getResultList() != null && q.getResultList().size() > 0 ) {
//			for (Question domain : listQuestion) {
//				listQuestionDto.add(new QuestionDto(domain));
//			}
//		}
		
		List<QuestionForGamesDto> list = q.getResultList();
		
		if(list != null && list.size() > 0) {
			list.get(0).setNumberOfWords(numberOfWords);
		}
		
//		for(QuestionForGamesDto dto : list) {
//			searchDto.setId(dto.getId());
//			List<QuestionForGamesDto> questions = getListRandomQuestionForGames(searchDto);
//			if(questions != null && questions.size() > 0) {
//				for(QuestionForGamesDto randomQuestion : questions) {
//					dto.getQuestions().add(randomQuestion);
//				}
//				
//			}
//		}
		

		Page<QuestionForGamesDto> page = new PageImpl<QuestionForGamesDto>(list, pageable, numberResult);
		return page;
	}
	
	private List<String> getAllowedVocabularyLevelsForCurrentUser() {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof User)) {
			return Collections.emptyList();
		}

		String studentLevel = ((User) authentication.getPrincipal()).getVocabularyLevel();
		if (studentLevel == null) {
			return Collections.emptyList();
		}

		studentLevel = studentLevel.trim().toUpperCase(Locale.ROOT);
		String[] cefrOrder = new String[] {"A1", "A2", "B1", "B2", "C1", "C2"};
		List<String> result = new ArrayList<String>();
		boolean includeLevel = false;

		for (String level : cefrOrder) {
			if (level.equals(studentLevel)) {
				includeLevel = true;
			}
			if (includeLevel) {
				result.add(level);
			}
		}

		return result;
	}

	@Override
	public Page<QuestionForTestsDto> getPageObjectForTests(QuestionDto searchDto, int pageIndex, int pageSize) {
		if (pageIndex > 0)
			pageIndex = pageIndex - 1;
		else
			pageIndex = 0;
		Pageable pageable = new PageRequest(pageIndex, pageSize);

		String textSearch = searchDto.getTextSearch();

		boolean readingLibrary = searchDto.isReadingLibrary() && Boolean.FALSE.equals(searchDto.getListeningTest());
		String testSort = searchDto.getTestSort();
		boolean nameDescending = "NAME_DESC".equals(testSort);
		boolean sortByName = nameDescending || "NAME_ASC".equals(testSort);
		String testSource = " from Question s where (1=1) ";
		String sql = readingLibrary
				? "select new com.globits.richy.dto.QuestionForTestsDto(s.id, s.title, s.status, folder.id, folder.name, owner.username)"
					+ " from Question s left join s.testFolder folder left join folder.owner owner where (1=1) "
				: "select new com.globits.richy.dto.QuestionForTestsDto(s)" + testSource;
		String matchSql = (sortByName ? "select s.id, s.title" : "select count(s.id)") + testSource;
		String whereClause = "";
		
		if(searchDto.getUserId() != null) {
			whereClause += " and s.user.id = :userId ";
		}
		List<Long> ids = new ArrayList<Long>();
		
		List<Long> testFolderIds = new ArrayList<Long>();
		if (searchDto.isWithoutTestFolder()) {
			whereClause += " and s.testFolder is null ";
		} else if (searchDto.getTestFolderId() != null) {
			testFolderIds = testFolderService.descendantIds(searchDto.getTestFolderId(), searchDto.isIncludeSubfolders());
			if (testFolderIds.isEmpty()) { return new PageImpl<QuestionForTestsDto>(new ArrayList<QuestionForTestsDto>(), pageable, 0L); }
			whereClause += " and s.testFolder.id in :testFolderIds ";
		}
		if(!searchDto.isWithoutTopics() && searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return new PageImpl<QuestionForTestsDto>(
							new ArrayList<QuestionForTestsDto>(), pageable, 0L);
				}
				
			}
			
		}

		boolean hasTopicRelationFilter = !searchDto.isWithoutTopics() && (searchDto.getTopicOwnerUserId() != null
				|| searchDto.getTopicCategoryId() != null
				|| searchDto.getTopicId() != null);
		if (searchDto.isWithoutTopics()) {
			whereClause += " and not exists (select qt.id from QuestionTopic qt where qt.question.id = s.id and qt.topic is not null) ";
		}
		if (hasTopicRelationFilter) {
			whereClause += " and exists (select qt.id from QuestionTopic qt where qt.question.id = s.id ";
			if (searchDto.getTopicOwnerUserId() != null) {
				whereClause += "and qt.topic.user.id = :topicOwnerUserId ";
			}
			if (searchDto.getTopicCategoryId() != null) {
				whereClause += "and qt.topic.topicCategory.id = :topicCategoryId ";
			}
			if (searchDto.getTopicId() != null) {
				whereClause += "and qt.topic.id = :filterTopicId ";
			}
			whereClause += ") ";
		}
		
		QuestionType questionType = null;
		if(searchDto.getQuestionType() != null && searchDto.getQuestionType().getId() !=null) {
			questionType = questionTypeRepository.getOne(searchDto.getQuestionType().getId());
			if(questionType != null && questionType.getId() != null) {
				whereClause += " and (s.questionType.id =:questionTypeId) ";
			}
		}
		
		// Status 8 is reserved for tests hidden from the administrator catalog.
		// Status 9 is a search-only value meaning "all tests except hidden".
		if (searchDto.getStatus() == 9) {
			whereClause += "and (s.status is null or s.status <> 8) ";
		} else if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
//		else {
//			whereClause += "and (s.status = 1 or s.status = 6 or s.status = 7) ";
//		}
		
		if(searchDto.getWebsite() != null) {
			whereClause += " and (s.website = :website) ";
		}

		// Historical Reading/Listening tests share type 11 and have no explicit
		// discriminator. Comprehensive tests do, so they can use the same tested
		// question tree without appearing in either IELTS catalogue.
		if (searchDto.getTestFormat() != null && !searchDto.getTestFormat().trim().isEmpty()) {
			whereClause += " and s.testFormat = :testFormat ";
		} else if (searchDto.getListeningTest() != null) {
			if (searchDto.getListeningTest()) {
				whereClause += " and (s.testFormat = 'LISTENING' or ((s.testFormat is null or s.testFormat not in ('COMPREHENSIVE','WRITING','READING','LISTENING','DAILY_LISTENING')) and s.pronounce is not null and length(trim(s.pronounce)) > 0)) ";
			} else {
				whereClause += " and (s.testFormat = 'READING' or ((s.testFormat is null or s.testFormat not in ('COMPREHENSIVE','WRITING','READING','LISTENING','DAILY_LISTENING')) and (s.pronounce is null or length(trim(s.pronounce)) = 0))) ";
			}
		}
		
		
		if (textSearch != null && textSearch.length() > 0) {
			if(searchDto.isFindExactWord()) {
				whereClause += " and (s.question = :textSearch ) ";	
			}else {
				whereClause += " and (s.question like :textSearch "
						+ " or s.author like :textSearch "
						+ " or s.title like :textSearch "
						+ " or s.motherTongue like :textSearch )";	
			}
		}
		
		whereClause += "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper) ";

		sql += whereClause;
		matchSql += whereClause;
		
		if (sortByName) {
			sql += " and s.id in :pageTestIds ";
		} else if ("MODIFIED_ASC".equals(testSort) || "MODIFIED_DESC".equals(testSort)) {
			sql += " order by coalesce(s.modifyDate, s.createDate) " + ("MODIFIED_ASC".equals(testSort) ? "ASC" : "DESC") + ", s.id DESC ";
		} else {
			sql += " order by s.ordinalNumber, s.createDate DESC, s.id DESC ";
		}
		
		TypedQuery<QuestionForTestsDto> q = manager.createQuery(sql, QuestionForTestsDto.class);
		Query matchedTests = manager.createQuery(matchSql);
		if (!testFolderIds.isEmpty()) {
			q.setParameter("testFolderIds", testFolderIds); matchedTests.setParameter("testFolderIds", testFolderIds);
		}

		if (hasTopicRelationFilter && searchDto.getTopicOwnerUserId() != null) {
			q.setParameter("topicOwnerUserId", searchDto.getTopicOwnerUserId());
			matchedTests.setParameter("topicOwnerUserId", searchDto.getTopicOwnerUserId());
		}
		if (hasTopicRelationFilter && searchDto.getTopicCategoryId() != null) {
			q.setParameter("topicCategoryId", searchDto.getTopicCategoryId());
			matchedTests.setParameter("topicCategoryId", searchDto.getTopicCategoryId());
		}
		if (hasTopicRelationFilter && searchDto.getTopicId() != null) {
			q.setParameter("filterTopicId", searchDto.getTopicId());
			matchedTests.setParameter("filterTopicId", searchDto.getTopicId());
		}
		
		Long numberOfWords = (long) 0;
		if(searchDto.getUserId() != null) {
			String sqlCountAll = "select count(s.id) from Question s where (1=1)  and s.user.id = :userId  ";
			Query qCountAll = manager.createQuery(sqlCountAll);
			qCountAll.setParameter("userId", searchDto.getUserId());
			numberOfWords = (Long) qCountAll.getSingleResult();
		}

		if (textSearch != null && textSearch.length() > 0) {
			if(searchDto.isFindExactWord()) {
				q.setParameter("textSearch", textSearch );
				matchedTests.setParameter("textSearch", textSearch );
			}else {
				q.setParameter("textSearch", '%' + textSearch + '%');
				matchedTests.setParameter("textSearch", '%' + textSearch + '%');
			}
			
		}
		
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
			matchedTests.setParameter("ids", ids);
		}
	
		if(questionType != null && questionType.getId() != null) {
			q.setParameter("questionTypeId", questionType.getId());
			matchedTests.setParameter("questionTypeId", questionType.getId());
		}
		
		q.setParameter("lower", searchDto.getLower());
		matchedTests.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		matchedTests.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
			matchedTests.setParameter("userId", searchDto.getUserId());
//			qCountAll.setParameter("userId", searchDto.getUserId());
		}
		
		if(searchDto.getStatus() != 3 && searchDto.getStatus() != 9) {
			q.setParameter("status", searchDto.getStatus());
			matchedTests.setParameter("status", searchDto.getStatus());
		}
		
		if(searchDto.getWebsite() != null) {
			q.setParameter("website",searchDto.getWebsite());
			matchedTests.setParameter("website",searchDto.getWebsite());
		}

		if (searchDto.getTestFormat() != null && !searchDto.getTestFormat().trim().isEmpty()) {
			q.setParameter("testFormat", searchDto.getTestFormat().trim());
			matchedTests.setParameter("testFormat", searchDto.getTestFormat().trim());
		}
		
		Page<QuestionForTestsDto> page;
		if (sortByName) {
			@SuppressWarnings("unchecked")
			List<Object[]> titles = matchedTests.getResultList();
			page = pageTestsByName(q, titles, pageable, nameDescending);
		} else {
			q.setFirstResult(pageable.getOffset());
			q.setMaxResults(pageSize);
			page = new PageImpl<>(q.getResultList(), pageable, (Long) matchedTests.getSingleResult());
		}
		if (readingLibrary) { loadReadingLibraryTopics(page.getContent()); }
		return page;
	}

	private Page<QuestionForTestsDto> pageTestsByName(TypedQuery<QuestionForTestsDto> query, List<Object[]> titles,
			Pageable pageable, boolean descending) {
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
		List<QuestionForTestsDto> cards = query.setParameter("pageTestIds", pageOrder.keySet()).getResultList();
		cards.sort(Comparator.comparingInt(card -> pageOrder.get(card.getId())));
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

	private void loadReadingLibraryTopics(List<QuestionForTestsDto> cards) {
		if (cards.isEmpty()) { return; }
		Map<Long, QuestionForTestsDto> byId = new HashMap<>();
		for (QuestionForTestsDto card : cards) { byId.put(card.getId(), card); }
		List<Object[]> tags = manager.createQuery(
				"select distinct link.question.id, topic.id, topic.name from QuestionTopic link join link.topic topic"
				+ " where link.question.id in :testIds order by link.question.id, topic.name, topic.id", Object[].class)
				.setParameter("testIds", byId.keySet()).getResultList();
		for (Object[] tag : tags) {
			TopicDto topic = new TopicDto();
			topic.setId((Long) tag[1]);
			topic.setName((String) tag[2]);
			byId.get((Long) tag[0]).getTopics().add(topic);
		}
	}
	
	@Override
	public Page<QuestionOnlyQuestionDto> getPageObjectOnlyQuestion(QuestionDto searchDto, int pageIndex, int pageSize) {
		if (pageIndex > 0)
			pageIndex = pageIndex - 1;
		else
			pageIndex = 0;
		Pageable pageable = new PageRequest(pageIndex, pageSize);

		String textSearch = searchDto.getTextSearch();

		String sql = "select new com.globits.richy.dto.QuestionOnlyQuestionDto(s.question) from QuestionTopic s where (1=1) "
				+ "and ( s.topic.id = 1011 or "
				+ " s.topic.id = 1012 or "
				+ " s.topic.id = 1013 or "
				+ " s.topic.id = 1015 or "
				+ " s.topic.id = 1018 or "
				+ " s.topic.id = 1018 or "
				+ " s.topic.id = 1020  )";
		
		String sqlCount = "select count(s.id) from QuestionTopic s where (1=1) "
				+ "and ( s.topic.id = 1011 or "
				+ " s.topic.id = 1012 or "
				+ " s.topic.id = 1013 or "
				+ " s.topic.id = 1015 or "
				+ " s.topic.id = 1018 or "
				+ " s.topic.id = 1018 or "
				+ " s.topic.id = 1020  )";
		
		String whereClause = "";

		sql += whereClause;
		sqlCount += whereClause;
		
		sql += " order by s.createDate DESC ";
		
		Query q = manager.createQuery(sql, QuestionOnlyQuestionDto.class);
		Query qCount = manager.createQuery(sqlCount);
		
		Long numberOfWords = (long) 0;
		
		q.setFirstResult((pageIndex) * pageSize);
		q.setMaxResults(pageSize);

		Long numberResult = (Long) qCount.getSingleResult();
		
		List<QuestionOnlyQuestionDto> list = q.getResultList();
		
//		if(list != null && list.size() > 0) {
//			list.get(0).setNumberOfWords(numberOfWords);
//		}
//		
//		for(QuestionDto dto : list) {
//			searchDto.setId(dto.getId());
//			List<QuestionDto> questions = getListRandomQuestion(searchDto);
//			if(questions != null && questions.size() > 0) {
//				for(QuestionDto randomQuestion : questions) {
//					dto.getQuestions().add(randomQuestion);
//				}
//				
//			}
//			
//		}
		

		Page<QuestionOnlyQuestionDto> page = new PageImpl<QuestionOnlyQuestionDto>(list, pageable, numberResult);
		return page;
	}
	
	@Override
	public Page<QuestionDto> getPageObjectReverse(QuestionDto searchDto, int pageIndex, int pageSize) {
		if (pageIndex > 0)
			pageIndex = pageIndex - 1;
		else
			pageIndex = 0;
		Pageable pageable = new PageRequest(pageIndex, pageSize);

		String textSearch = searchDto.getTextSearch();

		String sql = "select new com.globits.richy.dto.QuestionDto(s) from Question s where (1=1) ";
		String sqlCount = "select count(s.id) from Question s where (1=1) ";
		String whereClause = "";
		
		if(searchDto.getUserId() != null) {
			whereClause += " and s.user.id = :userId ";
		}
		List<Long> ids = new ArrayList<Long>();
		
		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return null;
				}
				
			}
			
		}
		
		QuestionType questionType = null;
		if(searchDto.getQuestionType() != null && searchDto.getQuestionType().getId() !=null) {
			questionType = questionTypeRepository.getOne(searchDto.getQuestionType().getId());
			if(questionType != null && questionType.getId() != null) {
				whereClause += " and (s.questionType.id =:questionTypeId) ";
			}
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		if(searchDto.getWebsite() != null) {
			whereClause += " and (s.website = :website) ";
		}
		
		
		if (textSearch != null && textSearch.length() > 0) {
			whereClause += " and (s.question like :textSearch "
					+ " or s.author like :textSearch "
					+ " or s.title like :textSearch "
					+ " or s.motherTongue like :textSearch )";
		}
		
		whereClause += "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper) ";

		sql += whereClause;
		sqlCount += whereClause;
		
		sql += " order by s.ordinalNumber, s.createDate ASC ";
		
		Query q = manager.createQuery(sql, QuestionDto.class);
		Query qCount = manager.createQuery(sqlCount);
		
		Long numberOfWords = (long) 0;
		if(searchDto.getUserId() != null) {
			String sqlCountAll = "select count(s.id) from Question s where (1=1)  and s.user.id = :userId  ";
			Query qCountAll = manager.createQuery(sqlCountAll);
			qCountAll.setParameter("userId", searchDto.getUserId());
			numberOfWords = (Long) qCountAll.getSingleResult();
		}

		if (textSearch != null && textSearch.length() > 0) {
			q.setParameter("textSearch", '%' + textSearch + '%');
			qCount.setParameter("textSearch", '%' + textSearch + '%');
		}
		
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
			qCount.setParameter("ids", ids);
		}
	
		if(questionType != null && questionType.getId() != null) {
			q.setParameter("questionTypeId", questionType.getId());
			qCount.setParameter("questionTypeId", questionType.getId());
		}
		
		q.setParameter("lower", searchDto.getLower());
		qCount.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		qCount.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
			qCount.setParameter("userId", searchDto.getUserId());
//			qCountAll.setParameter("userId", searchDto.getUserId());
		}
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
			qCount.setParameter("status", searchDto.getStatus());
		}
		
		if(searchDto.getWebsite() != null) {
			q.setParameter("website",searchDto.getWebsite());
			qCount.setParameter("website",searchDto.getWebsite());
		}
		
		q.setFirstResult((pageIndex) * pageSize);
		q.setMaxResults(pageSize);

		Long numberResult = (Long) qCount.getSingleResult();
//		Long numberOfWords = (Long) qCountAll.getSingleResult();
		
//		List<QuestionDto> listQuestionDto = new ArrayList<QuestionDto>();
//		List<Question> listQuestion = q.getResultList();
//		
//		if(q.getResultList() != null && q.getResultList().size() > 0 ) {
//			for (Question domain : listQuestion) {
//				listQuestionDto.add(new QuestionDto(domain));
//			}
//		}
		
		List<QuestionDto> list = q.getResultList();
		
		if(list != null && list.size() > 0) {
			list.get(0).setNumberOfWords(numberOfWords);
		}
		
		for(QuestionDto dto : list) {
			searchDto.setId(dto.getId());
			List<QuestionDto> questions = getListRandomQuestion(searchDto);
			if(questions != null && questions.size() > 0) {
				for(QuestionDto randomQuestion : questions) {
					dto.getQuestions().add(randomQuestion);
				}
				
			}
			
		}
		

		Page<QuestionDto> page = new PageImpl<QuestionDto>(list, pageable, numberResult);
		return page;
	}
	
	@Override
	public QuestionDto getRandomFlashCard(QuestionDto searchDto) {
		String sql = "select new com.globits.richy.dto.QuestionDto(s) from Question s where "
				+ "(s.questionType.id = 6) "
				+ "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper)  ";

		String whereClause = "";
		
		if(searchDto.getUserId() != null) {
			whereClause += " and s.user.id = :userId ";
		}
		
		
		List<Long> ids = new ArrayList<Long>();
		
		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return null;
				}
				
			}
			
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		whereClause += "ORDER BY newid() ";
		
		sql += whereClause;
		
		Query q = manager.createQuery(sql, QuestionDto.class);
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		q.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
		}
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
		}
		
		q.setMaxResults(1);

		QuestionDto ret = (QuestionDto) q.getSingleResult();

		return ret;
	}
	
	@Override
	public QuizDto getRandomFlashCardQuiz(QuizDto searchDto) {
		String sql = "select new com.globits.richy.dto.QuestionDto(s) from Question s where "
				+ "(s.questionType.id = 6) "
				+ "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper)  ";

		String whereClause = "";
		
		if(searchDto.getUserId() != null) {
			whereClause += " and s.user.id = :userId ";
		}
		
		
		List<Long> ids = new ArrayList<Long>();
		
		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return null;
				}
				
			}
			
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		whereClause += "ORDER BY newid() ";
		
		sql += whereClause;
		
		Query q = manager.createQuery(sql, QuestionDto.class);
		
//		q.setParameter("numberOfAnswers", searchDto.getNumberOfAnswers() - 1);
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		q.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
		}
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
		}
		
		q.setMaxResults(searchDto.getNumberOfAnswers() - 1); //4 answer => 1 answer gốc và 3 cái cần phải tìm random

		List<QuestionDto> questions = q.getResultList();
		
		QuizDto ret = new QuizDto();
		
		if(questions != null && questions.size() > 0) {
			for (QuestionDto dto : questions) {
				if(dto != null) {
					ret.getQuestions().add(dto);
				}	
			}
		}

		return ret;
	}
	
	public List<QuestionDto> getListRandomQuestion(QuestionDto searchDto) {
		String sql = "select new com.globits.richy.dto.QuestionDto(s) from Question s where "
				+ "(s.questionType.id = 6) "
				+ "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper)  ";

		String whereClause = "";
		
		if(searchDto.getUserId() != null && searchDto.getId() != null) {
			whereClause += " and (s.user.id = :userId) and (s.id != :id) ";
		}
		
		
		List<Long> ids = new ArrayList<Long>();
		
		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return null;
				}
				
			}
			
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		whereClause += "ORDER BY newid() ";
		
		sql += whereClause;
		
		Query q = manager.createQuery(sql, QuestionDto.class);
		
//		q.setParameter("numberOfAnswers", searchDto.getNumberOfAnswers() - 1);
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		q.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
			q.setParameter("id", searchDto.getId());
		}
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
		}
		
		q.setMaxResults(searchDto.getNumberOfAnswers() - 1); //4 answer => 1 answer gốc và 3 cái cần phải tìm random

		List<QuestionDto> ret = q.getResultList();

		return ret;
	}
	
	public List<QuestionForGamesDto> getListRandomQuestionForGames(QuestionDto searchDto) {
		String sql = "select new com.globits.richy.dto.QuestionForGamesDto(s) from Question s where "
				+ "(s.questionType.id = 6) "
				+ "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper)  ";

		String whereClause = "";
		
		if(searchDto.getUserId() != null && searchDto.getId() != null) {
			whereClause += " and (s.user.id = :userId) and (s.id != :id) ";
		}
		
		
		List<Long> ids = new ArrayList<Long>();
		
		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
			List<Long> topicIds = new ArrayList<Long>();
			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
					topicIds.add(dto.getTopic().getId());
				}	
			}
			if(topicIds != null && topicIds.size() > 0) {
				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
				
				if(ids != null && ids.size() > 0) {
					whereClause += " and (s.id in :ids) ";
				} else {
					return null;
				}
				
			}
			
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		if (searchDto.getStatus() != 3) {
			whereClause += "and (s.status =:status) ";
		}
		
		whereClause += "ORDER BY newid() ";
		
		sql += whereClause;
		
		Query q = manager.createQuery(sql, QuestionForGamesDto.class);
		
//		q.setParameter("numberOfAnswers", searchDto.getNumberOfAnswers() - 1);
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		q.setParameter("lower", searchDto.getLower());
		
		q.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			q.setParameter("userId", searchDto.getUserId());
			q.setParameter("id", searchDto.getId());
		}
		
		if(searchDto.getStatus() != 3) {
			q.setParameter("status", searchDto.getStatus());
		}
		
		if(ids != null && ids.size() > 0) {
			q.setParameter("ids", ids);
		}
		
		q.setMaxResults(searchDto.getNumberOfAnswers() - 1); //4 answer => 1 answer gốc và 3 cái cần phải tìm random

		List<QuestionForGamesDto> ret = q.getResultList();

		return ret;
	}

	@Override
	public List<QuestionDto> getListObject(QuestionDto searchDto, int pageIndex, int pageSize) {
		return null;
	}

	@Override
	public QuestionDto getObjectById(Long id) {
		return new QuestionDto(questionRepository.getOne(id));
	}

	@Override
	@Transactional(readOnly = true)
	public Map<Long, StudyReview> reviewStudyMistakes(Long testId, Map<Long, String> submissions) {
		if (submissions == null || submissions.isEmpty()) { return Collections.emptyMap(); }
		List<QuestionAnswer> slots = questionAnswerRepository.findStudyMistakeSlots(testId, new ArrayList<>(submissions.keySet()));
		return ComprehensiveFindMistakes.review(slots, submissions);
	}

	@Override
	public List<QuestionLevelDto> getFlashCardLevels(QuestionDto searchDto) {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof User)
				|| ((User) authentication.getPrincipal()).getId() == null) {
			throw new AccessDeniedException("Bạn cần đăng nhập để xuất từ vựng.");
		}
		if (searchDto == null) { searchDto = new QuestionDto(); }
		boolean isAdmin = VocabularyPolicy.hasRole(authentication, "ROLE_ADMIN");
		Long ownerId = isAdmin ? searchDto.getUserId() : ((User) authentication.getPrincipal()).getId();

		List<Long> topicIds = new ArrayList<Long>();
		if (searchDto.getQuestionTopics() != null) for(QuestionTopicDto item : searchDto.getQuestionTopics()) {
			if(item != null && item.getTopic() != null && item.getTopic().getId() != null) {
				topicIds.add(item.getTopic().getId());
			}
		}
		if(isAdmin && topicIds.isEmpty()) {
			return Collections.emptyList();
		}

		String hql = "select new com.globits.richy.dto.QuestionLevelDto("
				+ "q.id, q.question, q.pronounce, q.motherTongue, q.level, q.pronounceUk, q.pronounceUs) "
				+ "from Question q "
				+ "where q.questionType.id = 6 and q.parent is null ";
		if (!topicIds.isEmpty()) {
			hql += "and exists (select qt.id from QuestionTopic qt where qt.question.id = q.id and qt.topic.id in :topicIds) ";
		}
		if(ownerId != null) {
			hql += "and q.user.id = :userId ";
		}
		if(searchDto.getWebsite() != null) {
			hql += "and q.website = :website ";
		}
		hql += "order by q.ordinalNumber, q.createDate desc";

		Query query = manager.createQuery(hql, QuestionLevelDto.class);
		if (!topicIds.isEmpty()) { query.setParameter("topicIds", topicIds); }
		if(ownerId != null) {
			query.setParameter("userId", ownerId);
		}
		if(searchDto.getWebsite() != null) {
			query.setParameter("website", searchDto.getWebsite());
		}
		return query.getResultList();
	}

	@Override
	public QuestionLevelDto updateFlashCardLevel(Long id, String level) {
		if(id == null) {
			throw new IllegalArgumentException("Flashcard id is required");
		}

		String normalizedLevel = null;
		if(level != null && !level.trim().isEmpty()) {
			normalizedLevel = level.trim().toUpperCase(Locale.ROOT);
			if(!CEFR_LEVELS.contains(normalizedLevel)) {
				throw new IllegalArgumentException("Level must be one of A1, A2, B1, B2, C1, C2");
			}
		}

		Question domain = questionRepository.findOne(id);
		if(domain == null) {
			throw new IllegalArgumentException("Flashcard was not found");
		}

		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if(authentication == null || !(authentication.getPrincipal() instanceof User)) {
			throw new SecurityException("You do not have permission to update this flashcard");
		}
		User currentUser = (User) authentication.getPrincipal();
		boolean isAdmin = authentication.getAuthorities() != null
				&& authentication.getAuthorities().stream()
						.anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
		if(!isAdmin && (domain.getUser() == null || domain.getUser().getId() == null
				|| !domain.getUser().getId().equals(currentUser.getId()))) {
			throw new SecurityException("You do not have permission to update this flashcard");
		}

		domain.setLevel(normalizedLevel);
		domain.setModifiedBy(currentUser.getUsername());
		domain.setModifyDate(LocalDateTime.now());
		domain = questionRepository.save(domain);
		return new QuestionLevelDto(domain.getId(), domain.getQuestion(),
				domain.getPronounce(), domain.getMotherTongue(), domain.getLevel(), domain.getPronounceUk(), domain.getPronounceUs());
	}

	@Override
	@Transactional
	public QuestionForTestsDto updateTestStatus(Long id, int status) {
		if(id == null) {
			throw new IllegalArgumentException("Test id is required");
		}
		if(status != 6 && status != 7 && status != 8) {
			throw new IllegalArgumentException("Test status must be draft, published, or hidden");
		}

		Question domain = questionRepository.findOne(id);
		if(domain == null || domain.getParent() != null || domain.getQuestionType() == null
				|| !Long.valueOf(11L).equals(domain.getQuestionType().getId())) {
			throw new IllegalArgumentException("Test was not found");
		}

		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if(authentication == null || !authentication.isAuthenticated() || !(authentication.getPrincipal() instanceof User)) {
			throw new SecurityException("You do not have permission to update this test");
		}
		User currentUser = (User) authentication.getPrincipal();
		boolean isAdmin = authentication.getAuthorities() != null
				&& authentication.getAuthorities().stream()
						.anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
		if(!isAdmin && (domain.getUser() == null || domain.getUser().getId() == null
				|| !domain.getUser().getId().equals(currentUser.getId()))) {
			throw new SecurityException("You do not have permission to update this test");
		}

		if (status == 7) {
			if (DailyListeningServiceImpl.isDailyTest(domain)) {
				DailyListeningServiceImpl.validateForPublishing(domain);
			} else {
				QuestionDto stored = new QuestionDto(domain); stored.setStatus(7);
				String validation = com.globits.richy.question.ComprehensiveVideoValidation.validate(stored);
				if (validation == null) { validation = com.globits.richy.question.ComprehensiveListeningValidation.validate(stored); }
				if (validation != null) { throw new IllegalArgumentException(validation); }
			}
		}
		if (domain.getStatus() == status) { return new QuestionForTestsDto(domain); }
		domain.setStatus(status);
		domain.setModifiedBy(currentUser.getUsername());
		domain.setModifyDate(LocalDateTime.now());
		domain = questionRepository.save(domain);
		return new QuestionForTestsDto(domain);
	}

	@Override
	@Transactional
	public QuestionForTestsDto updateTestTitle(Long id, String title) {
		String normalizedTitle = title == null ? "" : title.trim();
		if (id == null || normalizedTitle.isEmpty() || normalizedTitle.length() > 255) {
			throw new IllegalArgumentException("Tên bài test phải có từ 1 đến 255 ký tự.");
		}
		Question domain = questionRepository.findOne(id);
		if (domain == null || domain.getParent() != null || domain.getQuestionType() == null
				|| !Long.valueOf(11L).equals(domain.getQuestionType().getId())) {
			throw new IllegalArgumentException("Không tìm thấy bài test.");
		}
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof User)) {
			throw new SecurityException("Bạn không có quyền đổi tên bài test này.");
		}
		User currentUser = (User) authentication.getPrincipal();
		boolean isAdmin = authentication.getAuthorities() != null && authentication.getAuthorities().stream()
				.anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
		if (!isAdmin && (currentUser.getId() == null || domain.getUser() == null || !currentUser.getId().equals(domain.getUser().getId()))) {
			throw new SecurityException("Bạn không có quyền đổi tên bài test này.");
		}
		if ("DAILY_LISTENING".equals(domain.getTestFormat())) {
			if (normalizedTitle.length() > 200) { throw new IllegalArgumentException("Tên bài cần từ 1 đến 200 ký tự."); }
			domain.setQuestion(normalizedTitle);
		}
		domain.setTitle(normalizedTitle);
		domain.setModifiedBy(currentUser.getUsername());
		domain.setModifyDate(LocalDateTime.now());
		questionRepository.save(domain);
		QuestionForTestsDto result = new QuestionForTestsDto();
		result.setId(domain.getId()); result.setTitle(domain.getTitle());
		return result;
	}

	@Override
	@Transactional(readOnly = true)
	public Page<QuestionDto> getVocabularyPage(QuestionDto search, int page, int size) {
		return vocabularyPage(search, page, size, "select new com.globits.richy.dto.QuestionDto(q)", QuestionDto.class);
	}

	@Override
	@Transactional(readOnly = true)
	public Page<VocabularyExportRowDto> getVocabularyExportPage(QuestionDto search, int page, int size) {
		return vocabularyPage(search, page, size,
				"select new com.globits.richy.dto.VocabularyExportRowDto(q.id, q.question, q.pronounce, q.motherTongue, q.level, q.pronounceUk, q.pronounceUs)",
				VocabularyExportRowDto.class);
	}

	private <T> Page<T> vocabularyPage(QuestionDto search, int page, int size, String projection, Class<T> resultType) {
		User owner = vocabularyUser(false);
		if (search == null) { search = new QuestionDto(); }
		int pageIndex = Math.max(0, page - 1), pageSize = Math.max(1, Math.min(500, size));
		Map<String, Object> parameters = new HashMap<String, Object>();
		String where = vocabularyFilter(search, owner.getId(), parameters);
		TypedQuery<T> rows = manager.createQuery(projection + where + " order by q.createDate desc, q.id desc", resultType);
		Query count = manager.createQuery("select count(q.id)" + where);
		parameters.forEach(rows::setParameter);
		parameters.forEach(count::setParameter);
		rows.setFirstResult(pageIndex * pageSize); rows.setMaxResults(pageSize);
		return new PageImpl<T>(rows.getResultList(), new PageRequest(pageIndex, pageSize), (Long) count.getSingleResult());
	}

	@Override
	@Transactional(readOnly = true)
	public List<Long> getVocabularySelection(QuestionDto search) {
		User owner = vocabularyUser(true);
		if (search == null || (search.getTopicId() == null && !search.isWithoutTopics())) {
			throw new IllegalArgumentException("Hãy chọn một bài hoặc mục Chưa vào bài trước.");
		}
		Map<String, Object> parameters = new HashMap<String, Object>();
		String where = vocabularyFilter(search, owner.getId(), parameters);
		TypedQuery<Long> ids = manager.createQuery("select q.id" + where, Long.class);
		parameters.forEach(ids::setParameter);
		return ids.getResultList();
	}

	// Older clients omit these fields. Only an explicit blank should clear an accent.
	private static void applyFlashcardIpa(Question card, QuestionDto dto) {
		if (dto.hasPronounceUk()) card.setPronounceUk(trimIpa(dto.getPronounceUk()));
		if (dto.hasPronounceUs()) card.setPronounceUs(trimIpa(dto.getPronounceUs()));
	}

	private static String trimIpa(String value) {
		return value == null || value.trim().isEmpty() ? null : value.trim();
	}

	private User vocabularyUser(boolean bulk) {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !authentication.isAuthenticated() || !(authentication.getPrincipal() instanceof User)
				|| ((User) authentication.getPrincipal()).getId() == null) {
			throw new AccessDeniedException("Bạn cần đăng nhập để xem từ vựng.");
		}
		String role = VocabularyPolicy.role(authentication);
		if (bulk && "VIEWER".equals(role)) { throw new AccessDeniedException("Bạn không có quyền thay đổi thẻ hàng loạt."); }
		return (User) authentication.getPrincipal();
	}

	private String vocabularyFilter(QuestionDto search, Long ownerId, Map<String, Object> parameters) {
		String where = " from Question q where q.questionType.id = 6 and q.parent is null and q.user.id = :owner";
		parameters.put("owner", ownerId);
		if (search.isWithoutTopics()) {
			where += " and not exists (select link.id from QuestionTopic link where link.question.id = q.id)";
		} else if (search.getTopicId() != null) {
			where += " and exists (select link.id from QuestionTopic link where link.question.id = q.id and link.topic.id = :lesson)";
			parameters.put("lesson", search.getTopicId());
		}
		if (search.getStatus() == 5) { where += " and q.status = 5"; }
		else if (search.getStatus() == 4) { where += " and q.status = 4"; }
		else if (search.getStatus() == 3) { where += " and (q.status is null or q.status <> 5)"; }
		String term = search.getTextSearch() == null ? "" : search.getTextSearch().trim().toLowerCase(Locale.ROOT);
		if (!term.isEmpty()) {
			where += search.isFindExactWord() ? " and lower(q.question) = :term"
					: " and (lower(q.question) like :term or lower(q.motherTongue) like :term)";
			parameters.put("term", search.isFindExactWord() ? term : "%" + term + "%");
		}
		return where;
	}

	@Override
	@Transactional
	public int moveVocabularyCards(VocabularyBulkActionDto request) {
		if (request == null || request.targetTopicId == null || request.targetTopicId.equals(request.sourceTopicId)) {
			throw new IllegalArgumentException("Hãy chọn một bài đích khác với bài hiện tại.");
		}
		return changeVocabularyCards(request, request.targetTopicId);
	}

	@Override
	@Transactional
	public int deleteVocabularyCards(VocabularyBulkActionDto request) {
		return changeVocabularyCards(request, null);
	}

	private int changeVocabularyCards(VocabularyBulkActionDto request, Long targetId) {
		User owner = vocabularyUser(true);
		if (request == null || request.cardIds == null || request.cardIds.isEmpty()
				|| request.cardIds.stream().anyMatch(id -> id == null || id < 1)) {
			throw new IllegalArgumentException("Hãy chọn ít nhất một thẻ hợp lệ.");
		}
		List<Long> ids = new ArrayList<Long>(new HashSet<Long>(request.cardIds));
		Collections.sort(ids);
		// Use the same per-owner lock as other vocabulary mutations.
		if (userRepository.findForVocabularyUpdate(owner.getId()) == null) {
			throw new AccessDeniedException("Không xác định được chủ sở hữu thẻ.");
		}
		if (request.sourceTopicId != null) { ownedVocabularyLesson(request.sourceTopicId, owner.getId()); }
		Topic target = targetId == null ? null : ownedVocabularyLesson(targetId, owner.getId());
		QuestionDto scope = new QuestionDto();
		scope.setStatus(0);
		scope.setTopicId(request.sourceTopicId);
		scope.setWithoutTopics(request.sourceTopicId == null);
		Map<String, Object> parameters = new HashMap<String, Object>();
		String where = vocabularyFilter(scope, owner.getId(), parameters);
		LocalDateTime now = LocalDateTime.now();
		// Keep each IN list under SQL Server's parameter limit. All batches share one transaction.
		int batchSize = 500;
		for (int from = 0; from < ids.size(); from += batchSize) {
			List<Long> batch = ids.subList(from, Math.min(from + batchSize, ids.size()));
			TypedQuery<Question> query = manager.createQuery("select q" + where + " and q.id in :ids order by q.id", Question.class);
			parameters.forEach(query::setParameter);
			List<Question> selected = query.setParameter("ids", batch).setLockMode(LockModeType.PESSIMISTIC_WRITE).getResultList();
			if (selected.size() != batch.size()) {
				throw new IllegalStateException("Danh sách thẻ đã thay đổi. Hãy tải lại và chọn lại thẻ.");
			}
			if (target == null) {
				Long children = manager.createQuery("select count(q.id) from Question q where q.parent.id in :ids", Long.class)
						.setParameter("ids", batch).getSingleResult();
				if (children > 0) { throw new IllegalStateException("Có thẻ chứa câu hỏi con. Hãy bỏ chọn thẻ đó trước khi xóa hàng loạt."); }
				for (Question card : selected) { manager.remove(card); }
			} else {
				for (Question card : selected) { moveVocabularyCard(card, request.sourceTopicId, target, owner.getUsername(), now); }
			}
		}
		questionRepository.flush();
		return ids.size();
	}

	private Topic ownedVocabularyLesson(Long id, Long ownerId) {
		Topic lesson = topicRepository.findOne(id);
		if (lesson == null || lesson.getUser() == null || !ownerId.equals(lesson.getUser().getId())) {
			throw new AccessDeniedException("Bạn chỉ được quản lý thẻ trong bài từ vựng của mình.");
		}
		return lesson;
	}

	private void moveVocabularyCard(Question card, Long sourceId, Topic target, String actor, LocalDateTime now) {
		Set<QuestionTopic> links = card.getQuestionTopics();
		if (links == null) {
			links = new HashSet<QuestionTopic>();
			card.setQuestionTopics(links);
		}
		boolean hasTarget = links.stream().anyMatch(link -> link.getTopic() != null && target.getId().equals(link.getTopic().getId()));
		if (sourceId != null) { links.removeIf(link -> link.getTopic() != null && sourceId.equals(link.getTopic().getId())); }
		if (!hasTarget) {
			QuestionTopic link = new QuestionTopic();
			link.setQuestion(card);
			link.setTopic(target);
			link.setCreatedBy(actor);
			link.setCreateDate(now);
			links.add(link);
		}
		card.setModifiedBy(actor);
		card.setModifyDate(now);
	}

	@Override
	@Transactional(readOnly = true)
	public com.globits.richy.dto.VocabularyUsageDto getVocabularyUsage() {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !authentication.isAuthenticated() || !(authentication.getPrincipal() instanceof User)
				|| ((User) authentication.getPrincipal()).getId() == null) {
			throw new AccessDeniedException("Bạn cần đăng nhập để xem hạn mức từ vựng.");
		}
		String role = VocabularyPolicy.role(authentication);
		Long userId = ((User) authentication.getPrincipal()).getId();
		Long words = questionRepository.countFlashCardsByUserId(userId), topics = topicRepository.countByUserId(userId);
		return new com.globits.richy.dto.VocabularyUsageDto(role, words == null ? 0 : words,
				VocabularyPolicy.wordLimit(authentication), topics == null ? 0 : topics, VocabularyPolicy.lessonLimit(authentication));
	}

	/** Editor boundary: learners save personal word fields, staff retain test editing. */
	@Override
	@Transactional
	public QuestionDto saveForCurrentUser(QuestionDto dto) {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !authentication.isAuthenticated()
				|| !(authentication.getPrincipal() instanceof User)) {
			throw new AccessDeniedException("Bạn cần đăng nhập để lưu từ.");
		}
		if (hasQuestionRole(authentication, "ROLE_ADMIN")) {
			return saveObject(dto);
		}
		boolean isUser = hasQuestionRole(authentication, "ROLE_USER");
		if (!isUser && !hasQuestionRole(authentication, "ROLE_VIEWER")) {
			throw new AccessDeniedException("Bạn không có quyền lưu từ.");
		}
		if (dto == null) { throw new IllegalArgumentException("Chưa có dữ liệu từ cần lưu."); }
		Question stored = dto.getId() == null ? null : questionRepository.findOne(dto.getId());
		boolean requestsFlashCard = dto.getQuestionType() != null && Long.valueOf(6L).equals(dto.getQuestionType().getId());
		boolean storedFlashCard = stored != null && stored.getQuestionType() != null
				&& Long.valueOf(6L).equals(stored.getQuestionType().getId());
		if (requestsFlashCard || storedFlashCard) {
			return saveBasicFlashCard(dto, stored, (User) authentication.getPrincipal());
		}
		if (isUser) { return saveObject(dto); }
		throw new AccessDeniedException("Bạn chỉ được thêm và lưu flashcard cá nhân.");
	}

	private boolean hasQuestionRole(Authentication authentication, String role) {
		return authentication.getAuthorities() != null && authentication.getAuthorities().stream()
				.anyMatch(authority -> role.equals(authority.getAuthority()));
	}

	private QuestionDto saveBasicFlashCard(QuestionDto dto, Question stored, User currentUser) {
		Long currentUserId = currentUser.getId();
		if (currentUserId == null || (dto.getUserId() != null && !currentUserId.equals(dto.getUserId()))) {
			throw new AccessDeniedException("Bạn chỉ được lưu từ của chính mình.");
		}
		if (dto.getQuestionType() != null && !Long.valueOf(6L).equals(dto.getQuestionType().getId())) {
			throw new AccessDeniedException("Không thể đổi loại dữ liệu của flashcard.");
		}
		if (dto.getParent() != null || (dto.getSubQuestions() != null && !dto.getSubQuestions().isEmpty())
				|| dto.getTestFolderId() != null || (dto.getTestFormat() != null && !dto.getTestFormat().trim().isEmpty())) {
			throw new AccessDeniedException("Bạn chỉ được lưu các trường cơ bản của flashcard.");
		}
		if (dto.getId() != null && (stored == null || stored.getQuestionType() == null
				|| !Long.valueOf(6L).equals(stored.getQuestionType().getId()) || stored.getParent() != null
				|| stored.getUser() == null || !currentUserId.equals(stored.getUser().getId()))) {
			throw new AccessDeniedException("Bạn chỉ được sửa flashcard do chính mình tạo.");
		}
		String word = dto.getQuestion() == null ? "" : dto.getQuestion().trim();
		QuestionDto result = new QuestionDto();
		String validation = VocabularyPolicy.validateIpa(dto.getPronounceUk(), dto.getPronounceUs());
		if (validation == null) validation = VocabularyPolicy.validateText(word, dto.getPronounce(), dto.getMotherTongue(), null, false);
		if (validation != null) { result.setMessage(validation); return result; }
		String message = "Successfully";
		LocalDateTime now = LocalDateTime.now();
		if (stored == null) {
			Set<QuestionTopic> lessonLinks = new HashSet<QuestionTopic>();
			Set<Long> lessonIds = new HashSet<Long>();
			if (dto.getQuestionTopics() != null) {
				for (QuestionTopicDto link : dto.getQuestionTopics()) {
					if (link == null || link.getTopic() == null || link.getTopic().getId() == null) { continue; }
					Long lessonId = link.getTopic().getId();
					if (!lessonIds.add(lessonId)) { continue; }
					com.globits.richy.domain.Topic lesson = topicRepository.findOne(lessonId);
					if (lesson == null || lesson.getUser() == null || !currentUserId.equals(lesson.getUser().getId())) {
						throw new AccessDeniedException("Bạn chỉ được thêm từ vào bài từ vựng của chính mình.");
					}
					QuestionTopic newLink = new QuestionTopic();
					newLink.setTopic(lesson); newLink.setCreateDate(now); newLink.setCreatedBy(currentUser.getUsername());
					lessonLinks.add(newLink);
				}
			}
			// Serialize creates for this account so simultaneous requests cannot exceed the quota.
			User owner = userRepository.findForVocabularyUpdate(currentUserId);
			if (owner == null) { throw new AccessDeniedException("Không xác định được chủ sở hữu flashcard."); }
			long limit = VocabularyPolicy.wordLimit(SecurityContextHolder.getContext().getAuthentication());
			Long count = questionRepository.countFlashCardsByUserId(currentUserId);
			if (limit >= 0 && count != null && count >= limit) {
				result.setMessage(VocabularyPolicy.wordLimitMessage(count, limit)); return result;
			}
			QuestionType flashCardType = questionTypeRepository.findOne(6L);
			if (flashCardType == null) { throw new IllegalStateException("Flashcard type is unavailable"); }
			List<Question> duplicates = questionRepository.findByQuestion(word, currentUserId);
			if (duplicates != null && !duplicates.isEmpty()) { message += ", but there is another card like this"; }
			stored = new Question();
			stored.setUser(owner);
			stored.setQuestionType(flashCardType);
			stored.setType(1);
			stored.setStatus(1);
			stored.setCreateDate(now);
			stored.setCreatedBy(currentUser.getUsername());
			for (QuestionTopic link : lessonLinks) { link.setQuestion(stored); }
			stored.setQuestionTopics(lessonLinks);
		}
		// Do not copy associations, description, CEFR level, status or learning history.
		stored.setQuestion(word);
		stored.setPronounce(dto.getPronounce());
		applyFlashcardIpa(stored, dto);
		stored.setMotherTongue(dto.getMotherTongue());
		stored.setModifyDate(now);
		stored.setModifiedBy(currentUser.getUsername());
		result = new QuestionDto(questionRepository.save(stored));
		result.setMessage(message);
		return result;
	}

	@Override
	@Transactional
	public QuestionDto saveObject(QuestionDto dto) {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		User modifiedUser = null;
		boolean isAdmin = false;
		LocalDateTime currentDate = LocalDateTime.now();
		String currentUserName = "Unknown User";
		if (authentication != null) {
			modifiedUser = (User) authentication.getPrincipal();
			currentUserName = modifiedUser.getUsername();
			isAdmin = authentication.getAuthorities() != null
					&& authentication.getAuthorities().stream()
							.anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
		}
		QuestionDto ret = new QuestionDto();
		String message = "Successfully";
		if(dto == null) {
			return null;
		}
		boolean flashCardRequest = dto.getQuestionType() != null && Long.valueOf(6L).equals(dto.getQuestionType().getId())
				&& dto.getParent() == null && (dto.getTestFormat() == null || dto.getTestFormat().trim().isEmpty());
		if (flashCardRequest) {
			String textValidation = VocabularyPolicy.validateIpa(dto.getPronounceUk(), dto.getPronounceUs());
			if (textValidation == null) textValidation = VocabularyPolicy.validateText(dto.getQuestion(), dto.getPronounce(), dto.getMotherTongue(), dto.getDescription(), true);
			if (textValidation != null) { ret.setMessage(textValidation); return ret; }
		}
		String videoValidation = com.globits.richy.question.ComprehensiveVideoValidation.validate(dto);
		if (videoValidation != null) {
			ret.setMessage(videoValidation);
			return ret;
		}
		String listeningValidation = com.globits.richy.question.ComprehensiveListeningValidation.validate(dto);
		if (listeningValidation != null) {
			ret.setMessage(listeningValidation);
			return ret;
		}
		String level = null;
		com.globits.richy.domain.TestFolder selectedTestFolder = null;
		if (dto.getTestFolderId() != null) {
			selectedTestFolder = testFolderRepository.findOne(dto.getTestFolderId());
			if (selectedTestFolder == null) { ret.setMessage("Folder không còn tồn tại. Hãy chọn lại folder."); return ret; }
			if (!selectedTestFolder.getTestMode().equals(TestFolderServiceImpl.modeForTest(dto.getTestFormat(), dto.getPronounce()))) {
				ret.setMessage("Folder và bài test phải thuộc cùng loại test."); return ret;
			}
			if (!isAdmin && (modifiedUser == null || selectedTestFolder.getOwner() == null
					|| !selectedTestFolder.getOwner().getId().equals(modifiedUser.getId()))) {
				ret.setMessage("Hãy chọn folder của bạn để lưu test."); return ret;
			}
		}
		if ("COMPREHENSIVE".equals(dto.getTestFormat())) { dto.setQuestionTopics(new ArrayList<QuestionTopicDto>()); }
		if(dto.getLevel() != null && !dto.getLevel().trim().isEmpty()) {
			level = dto.getLevel().trim().toUpperCase(Locale.ROOT);
			if(!CEFR_LEVELS.contains(level)) {
				ret.setMessage("Level must be one of A1, A2, B1, B2, C1, C2");
				return ret;
			}
		}
		Question domain = null;
		if(dto.getId() != null) {
			domain = questionRepository.getOne(dto.getId());
		}
		if(domain != null) {
			domain.setModifiedBy(currentUserName);
			domain.setModifyDate(currentDate);
		}
		if(domain == null) {
			if(dto.getQuestion() != null && modifiedUser.getId() != null) {
				List<Question> questionExists = questionRepository.findByQuestion(dto.getQuestion().trim(),modifiedUser.getId());	
				Question questionExist = null;
				if(questionExists != null && questionExists.size() > 0) {
					questionExist = questionExists.get(0);
				}
				if(questionExist != null && questionExist.getId() != null) {
					message = message + ", but there is another card like this";
					ret.setMessage(message);
				}
			}
			
			domain = new Question();
			domain.setCreateDate(currentDate);
			domain.setCreatedBy(currentUserName);
			
			// Tài khoản thường bị giới hạn số từ; ADMIN không bị giới hạn.
			Long numberOfQuestions = (long) 0;
			if(!isAdmin && modifiedUser != null && modifiedUser.getId() != null) {
				long wordLimit = 20000L;
				if (flashCardRequest) {
					userRepository.findForVocabularyUpdate(modifiedUser.getId());
					wordLimit = VocabularyPolicy.wordLimit(authentication);
					numberOfQuestions = questionRepository.countFlashCardsByUserId(modifiedUser.getId());
				} else { numberOfQuestions = questionRepository.countByUserId(modifiedUser.getId()); }
				if(numberOfQuestions != null && numberOfQuestions >= wordLimit) {
					ret.setMessage(flashCardRequest ? VocabularyPolicy.wordLimitMessage(numberOfQuestions, wordLimit) : "You can only create no more than 20.000 words");
					return ret;
				}
			}
		}
//		if(dto.getQuestion() != null) {
//			domain.setQuestion(dto.getQuestion().trim());
//		}
		if(dto.getQuestion() != null) {
			if(dto.getQuestionType() != null && dto.getQuestionType().getId() == 6) {//hard code: id = 6 => flascard
				if(test.isShortEnoughString(dto.getQuestion())) {
					domain.setQuestion(dto.getQuestion());
				}else {
					message = "Should be less than 200 characters";
					ret.setMessage(message);
					return ret;
				}
			} else if(test.isLongEnoughString(dto.getQuestion())) {
				domain.setQuestion(dto.getQuestion());
			}else {
				message = "Your text is way too long";
				ret.setMessage(message);
				return ret;
			}
			
			
			
		}
		
		
		if(test.isShortEnoughString(dto.getPronounce())) {
			domain.setPronounce(dto.getPronounce());
			if (flashCardRequest) applyFlashcardIpa(domain, dto);
			domain.setVideoUrl(dto.getVideoUrl());
			domain.setVideoTimeSeconds(dto.getVideoTimeSeconds());
			domain.setVideoAnswerSeconds(dto.getVideoAnswerSeconds());
		}else {
			message = "Should be less than 200 characters";
			ret.setMessage(message);
			return ret;
		}
		
		if(flashCardRequest || test.isShortEnoughString(dto.getMotherTongue())) {
			domain.setMotherTongue(dto.getMotherTongue());
		}else {
			message = "Should be less than 200 characters";
			ret.setMessage(message);
			return ret;
		}
		
		if(test.isLongEnoughString(dto.getDescription())) {
			domain.setDescription(dto.getDescription());
		}else {
			message = "Your text is way too long";
			ret.setMessage(message);
			return ret;
		}
		
//		if(dto.getDescription() != null) {
//			domain.setDescription(dto.getDescription().trim());
//		}
		
		if(dto.getExamples() != null) {
			domain.setExamples(dto.getExamples().trim());
		}
		if(dto.getUserId() != null) {
			User user = userRepository.getOne(dto.getUserId());
			if(user != null) {
				domain.setUser(user);
			}
		}
		
		domain.setOrdinalNumber(dto.getOrdinalNumber());
		domain.setType(dto.getType());
		domain.setStatus(dto.getStatus());
		domain.setCorrectAnswer(dto.getCorrectAnswer());
		domain.setTimeReviewd(dto.getTimeReviewd());
		domain.setWrongAnswer(dto.getWrongAnswer());
		domain.setAuthor(dto.getAuthor());
		domain.setCountWords(dto.getCountWords());
		domain.setTitle(dto.getTitle());
		domain.setWebsite(dto.getWebsite());
		domain.setTestFormat(dto.getTestFormat());
		domain.setTestFolder(selectedTestFolder);
		domain.setLevel(level);
		if(dto.getParent() != null && dto.getParent().getId() !=null) {
			Question object = questionRepository.getOne(dto.getParent().getId());
			if(object != null){
				domain.setParent(object);	
			}
		}
		
		QuestionTreeSaveContext treeSave = new QuestionTreeSaveContext(dto);
		setListSubQuestions(dto, domain, currentDate, currentUserName, treeSave);
//		setListQuestionAnswers(dto,domain,currentDate,currentUserName);
//		if(dto.getSubQuestions()!=null && dto.getSubQuestions().size()>0) {
//			HashSet<Question> subQuestions = new HashSet<Question>();
//			for(QuestionDto sDto: dto.getSubQuestions()) {
//				Question subQuestion = null;
//				if(sDto.getId()!=null) {
//					subQuestion= questionRepository.findOne(sDto.getId());
//				}
//				if(subQuestion==null) {
//					subQuestion = new Question();
//					subQuestion.setCreateDate(currentDate);
//					subQuestion.setCreatedBy(currentUserName);
//				}
//				subQuestion.setQuestion(sDto.getQuestion());
//				if(sDto.getQuestionType() != null && sDto.getQuestionType().getId() != null) {
//					subQuestion.setQuestionType(questionTypeRepository.getOne(sDto.getQuestionType().getId()));
//				}
//				
//				if(sDto.getSubQuestions() != null )
//				
//				subQuestion.setOrdinalNumber(sDto.getOrdinalNumber());
//				subQuestion.setParent(domain);
//				subQuestions.add(subQuestion);
//			}
//			if(domain.getSubQuestions()!=null) {
//				domain.getSubQuestions().clear();
//				domain.getSubQuestions().addAll(subQuestions);
//			}else {
//				domain.setSubQuestions(subQuestions);
//			}
//		}
		
		if(dto.getQuestionType() != null && dto.getQuestionType().getId() != null) {
			domain.setQuestionType(questionTypeRepository.getOne(dto.getQuestionType().getId()));
		}
//		if(dto.getQuestionAnswers() !=null && dto.getQuestionAnswers().size()>0) {
//			HashSet<QuestionAnswer> childrens = new HashSet<QuestionAnswer>();
//			for(QuestionAnswerDto q:dto.getQuestionAnswers()) {
//				QuestionAnswer children = null;
//				if(q.getId()!=null) {
//					children= questionAnswerRepository.getOne(q.getId());
//				}
//				if(children == null) {
//					children = new QuestionAnswer();
//					children.setCreateDate(currentDate);
//					children.setCreatedBy(currentUserName);
//				}
//				children.setQuestion(domain);
//				if(q.getAnswer() != null && q.getAnswer().getId() != null) {
//					children.setAnswer(answerRepository.getOne(q.getAnswer().getId()));
//				}
//				childrens.add(children);
//			}
//			if(domain.getQuestionAnswers()!=null) {
//				domain.getQuestionAnswers().clear();
//				domain.getQuestionAnswers().addAll(childrens);
//			}else {
//				domain.setQuestionAnswers(childrens);
//			}
//		}else if(dto.getQuestionAnswers()==null || dto.getQuestionAnswers().size()<=0) {
//			if(domain.getQuestionAnswers() != null && domain.getQuestionAnswers().size() > 0) {
//				domain.getQuestionAnswers().clear();
//			}
//		}
		
		// Flashcard editors no longer create/edit answer options. Keep legacy
		// links intact because historical learning results may still reference them.
		boolean editAnswerOptions = domain.getQuestionType() == null
				|| !Long.valueOf(6L).equals(domain.getQuestionType().getId()) || domain.getParent() != null
				|| (domain.getTestFormat() != null && !domain.getTestFormat().trim().isEmpty());
		if (editAnswerOptions && dto.getQuestionAnswers() != null && dto.getQuestionAnswers().size() > 0) {

		    int validAnswerCount = 0;

		    for (QuestionAnswerDto q : dto.getQuestionAnswers()) {
		        if (q != null
		                && q.getAnswer() != null
		                && q.getAnswer().getAnswer() != null
		                && !q.getAnswer().getAnswer().trim().isEmpty()) {
		            validAnswerCount++;
		        }
		    }

		    if (validAnswerCount > MAX_QUESTION_ANSWERS) {
		        ret.setMessage("You can only add up to 30 answers");
		        return ret;
		    }

		    HashSet<QuestionAnswer> childrens = new HashSet<QuestionAnswer>();
		    int index = 1;

		    for (QuestionAnswerDto q : dto.getQuestionAnswers()) {

		        // BỎ QUA nếu QuestionAnswerDto null
		        if (q == null) {
		            continue;
		        }

		        // BỎ QUA nếu answer null hoặc text rỗng
		        if (q.getAnswer() == null
		                || q.getAnswer().getAnswer() == null
		                || q.getAnswer().getAnswer().trim().isEmpty()) {
		            continue;
		        }

		        QuestionAnswer children = null;

		        if (q.getId() != null) {
		            children = questionAnswerRepository.getOne(q.getId());
		        }

		        if (children == null) {
		            children = new QuestionAnswer();
		            children.setCreateDate(currentDate);
		            children.setCreatedBy(currentUserName);
		        }

		        children.setQuestion(domain);

		        Answer answer = null;

		        if (q.getAnswer().getId() != null) {
		            answer = answerRepository.getOne(q.getAnswer().getId());
		        }

		        if (answer == null) {
		            answer = new Answer();
		            answer.setCreateDate(currentDate);
		            answer.setCreatedBy(currentUserName);
		        }

		        answer.setAnswer(q.getAnswer().getAnswer().trim());
		        answer = answerRepository.save(answer);

		        children.setAnswer(answer);
		        children.setCorrect(q.isCorrect());

		        if (q.getOrdinalNumberQuestionAnswer() != null) {
		            children.setOrdinalNumber(q.getOrdinalNumberQuestionAnswer());
		        } else {
		            children.setOrdinalNumber(index);
		        }

		        childrens.add(children);
		        index++;
		    }

		    if (domain.getQuestionAnswers() != null) {
		        domain.getQuestionAnswers().clear();
		        domain.getQuestionAnswers().addAll(childrens);
		    } else {
		        domain.setQuestionAnswers(childrens);
		    }

		} else if (editAnswerOptions) {
		    if (domain.getQuestionAnswers() != null && domain.getQuestionAnswers().size() > 0) {
		        domain.getQuestionAnswers().clear();
		    }
		}
		
		if(dto.getQuestionTopics() !=null && dto.getQuestionTopics().size()>0) {
			HashSet<QuestionTopic> childrens = new HashSet<QuestionTopic>();
			for(QuestionTopicDto q:dto.getQuestionTopics()) {
				QuestionTopic children = null;
				if(q.getId()!=null) {
					children= questionTopicRepository.getOne(q.getId());
				}
				if(children == null) {
					children = new QuestionTopic();
					children.setCreateDate(currentDate);
					children.setCreatedBy(currentUserName);
				}
				children.setQuestion(domain);
				if(q.getTopic() != null && q.getTopic().getId() != null) {
					children.setTopic(topicRepository.getOne(q.getTopic().getId()));
				}
				childrens.add(children);
			}
			if(domain.getQuestionTopics()!=null) {
				domain.getQuestionTopics().clear();
				domain.getQuestionTopics().addAll(childrens);
			}else {
				domain.setQuestionTopics(childrens);
			}
		}else if(dto.getQuestionTopics()==null || dto.getQuestionTopics().size()<=0) {
			if(domain.getQuestionTopics() != null && domain.getQuestionTopics().size() > 0) {
				domain.getQuestionTopics().clear();
			}
		}
		domain = questionRepository.save(domain);
		if (!treeSave.movedFromParents.isEmpty()) {
			// A child retained elsewhere in the submitted tree is a move, not
			// an orphan. Flush its owning parent FK before refreshing the old
			// inverse collections so the returned DTO contains it only once.
			manager.flush();
			for (Question oldParent : treeSave.movedFromParents) { manager.refresh(oldParent); }
		}
		ret = new QuestionDto(domain);
		ret.setMessage(message);
		return ret;
	}

	@Override
	@Transactional
	public boolean deleteObject(Long id) {
		if(id == null) {
			return false;
		}
		Question domain = questionRepository.getOne(id);
		if(domain == null) {
			return false;
		}
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof User)
				|| (!VocabularyPolicy.hasRole(authentication, "ROLE_ADMIN")
					&& (domain.getUser() == null || domain.getUser().getId() == null
						|| !domain.getUser().getId().equals(((User) authentication.getPrincipal()).getId())))) {
			throw new AccessDeniedException("Bạn chỉ được xóa dữ liệu do chính mình tạo.");
		}
		questionRepository.delete(domain);
		return true;
	}

	@Override
	public QuestionDto getRandomObject(int from, int to) {
		String sql = "select new com.globits.richy.dto.QuestionDto(s) from Question s where (s.type >= :from and s.type <= :to) ORDER BY newid()";

		
		
		
		Query q = manager.createQuery(sql, QuestionDto.class);
		
		q.setParameter("from", from);
	
		
		q.setParameter("to", to);
		
		q.setMaxResults(1);

		QuestionDto ret = (QuestionDto) q.getSingleResult();

		return ret;
	}
	
	
	public static String deAccent(String str) {
        String nfdNormalizedString = Normalizer.normalize(str, Normalizer.Form.NFD); 
        Pattern pattern = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
        return pattern.matcher(nfdNormalizedString).replaceAll("");
    }

	@Override
	public QuestionDto answerQuestion(QuestionDto dto) {
		if(dto == null || dto.getAnswerText() == null || dto.getId() == null) {
			return null;
		}
		QuestionDto ret = new QuestionDto();
		
		String clientText = dto.getAnswerText().replaceAll("[\\[\\].\n\",:?'(){};-=/]", "");
		clientText = clientText.toLowerCase();
		clientText = clientText.replaceAll("\\s{2,}", " ").trim();
		String[] listClientText = clientText.split(" ");
		clientText = clientText.replaceAll(" ", "");
		clientText = deAccent(clientText);
		
		List<Answer> list = questionAnswerRepository.getQuestionAnswerBy(dto.getId());
		if(list != null && list.size() > 0) {
			for (Answer answer : list) {
				if(answer != null) {
					String serverText = answer.getText().replaceAll("[\\[\\].\n\",:?'(){};-=/]", "");
					ret.setCorrectText(serverText.trim());
					serverText = serverText.toLowerCase();
					serverText = serverText.replaceAll("\\s{2,}", " ").trim();
					String[] listServerText = serverText.split(" ");
					serverText = serverText.replaceAll(" ", "");
					serverText = deAccent(serverText);
					if(serverText.equals(clientText)) {
						ret.setResult(true); 
						break;
					}else {
						ret.setResult(false); 
						boolean found = false;
						int i = 0;
						String wrongText = "";
						String correctText = "";
						while(!found && i < listClientText.length) {
							String text1 = deAccent(listClientText[i]);
							String text2 = deAccent(listServerText[i]);
							wrongText += listClientText[i] + " ";
							correctText += listServerText[i] + " ";
							if(!text1.equals(text2)) {
								found = true;
							}
							i++;
						}
						ret.setWrongText(wrongText.trim());
						
					}
				}
			}
		}
		
		return ret;
	}
	
	@Override
	public QuestionDto answerQuestionCatechism(QuestionDto dto) {
		if(dto == null || dto.getAnswerText() == null || dto.getId() == null) {
			return null;
		}
		QuestionDto ret = new QuestionDto();
		
		if(dto.getId() != null) {
			ret = getObjectById(dto.getId());	
		}
		
		ret.setTimeReviewd(ret.getTimeReviewd() + 1);
		
		String clientText = dto.getAnswerText();
		
		clientText = processText(clientText);
		
		String[] listClientText = clientText.split(" ");
		clientText = clientText.replaceAll(" ", "");
		clientText = deAccent(clientText);
		
		
		String serverText = dto.getDescription();
		
		serverText = processText(serverText);
		
		String[] listServerText = serverText.split(" ");
		serverText = serverText.replaceAll(" ", "");
		serverText = deAccent(serverText);
		
		if(serverText.equals(clientText)) {
			ret.setCorrectAnswer(ret.getCorrectAnswer() + 1);
			ret.setResult(true); 
			saveObject(ret);
		}else {
			ret.setResult(false); 
			ret.setWrongAnswer(ret.getWrongAnswer() + 1);
			saveObject(ret);
			
			boolean found = false;
			int i = 0;
			String wrongText = "";
			String correctText = "";
			while(!found && i < listClientText.length) {
				String text1 = deAccent(listClientText[i]);
				String text2 = deAccent(listServerText[i]);
				wrongText += listClientText[i] + " ";
				correctText += listServerText[i] + " ";
				if(!text1.equals(text2)) {
					found = true;
				}
				i++;
			}
			
			ret.setCorrectText(correctText.trim());
			ret.setWrongText(wrongText.trim());
		}
		
		
		return ret;
	}

	private static final class QuestionTreeSaveContext {
		private final Set<Long> retainedQuestionIds = new HashSet<Long>();
		private final Set<Question> movedFromParents = new HashSet<Question>();
		private QuestionTreeSaveContext(QuestionDto root) { collect(root); }
		private void collect(QuestionDto question) {
			if (question == null) { return; }
			if (question.getId() != null) { retainedQuestionIds.add(question.getId()); }
			if (question.getSubQuestions() != null) {
				for (QuestionDto child : question.getSubQuestions()) { collect(child); }
			}
		}
	}

	public void setListSubQuestions(QuestionDto dto, Question parentQuestion,LocalDateTime currentDate, String currentUserName) {
		setListSubQuestions(dto, parentQuestion, currentDate, currentUserName, new QuestionTreeSaveContext(dto));
	}

	private void setListSubQuestions(QuestionDto dto, Question parentQuestion, LocalDateTime currentDate,
			String currentUserName, QuestionTreeSaveContext treeSave) {
		if(dto.getSubQuestions()!=null && dto.getSubQuestions().size()>0) {
			HashSet<Question> subQuestions = new HashSet<Question>();
			for(QuestionDto sDto: dto.getSubQuestions()) {
				Question subQuestion = null;
				if(sDto.getId()!=null) {
					subQuestion= questionRepository.findOne(sDto.getId());
				}
				boolean newSubQuestion = subQuestion == null;
				if(subQuestion==null) {
					subQuestion = new Question();
					subQuestion.setCreateDate(currentDate);
					subQuestion.setCreatedBy(currentUserName);
				}
				subQuestion.setQuestion(sDto.getQuestion());
				if (!test.isLongEnoughString(sDto.getDescription())) {
					throw new IllegalArgumentException("Your text is way too long");
				}
				subQuestion.setDescription(sDto.getDescription());
				subQuestion.setTitle(sDto.getTitle());
				subQuestion.setPronounce(sDto.getPronounce());
				if (sDto.getType() == 18 || sDto.getType() == 19) { subQuestion.setMotherTongue(sDto.getMotherTongue()); }
				subQuestion.setVideoUrl(sDto.getVideoUrl());
				subQuestion.setVideoTimeSeconds(sDto.getVideoTimeSeconds());
				subQuestion.setVideoAnswerSeconds(sDto.getVideoAnswerSeconds());
				if(sDto.getQuestionType() != null && sDto.getQuestionType().getId() != null) {
					subQuestion.setQuestionType(questionTypeRepository.getOne(sDto.getQuestionType().getId()));
				}
				Question previousParent = subQuestion.getParent();
				if (previousParent != null && previousParent != parentQuestion
						&& (previousParent.getId() == null || parentQuestion.getId() == null
								|| !previousParent.getId().equals(parentQuestion.getId()))) {
					treeSave.movedFromParents.add(previousParent);
				}
				subQuestion.setParent(parentQuestion);
				subQuestion.setOrdinalNumber(sDto.getOrdinalNumber());
				subQuestion.setType(sDto.getType());
				if (newSubQuestion && manager != null && manager.contains(parentQuestion)) {
					// Existing roots are saved with merge(). Register a new Part
					// before moving managed children to it, so merge cannot leave
					// their parent pointing at a separate transient instance.
					manager.persist(subQuestion);
				}
				
				if(sDto.getSubQuestions() != null && sDto.getSubQuestions().size() > 0) {
					setListSubQuestions(sDto,subQuestion,currentDate,currentUserName,treeSave);
				}
				
				if(sDto.getQuestionAnswers() != null && sDto.getQuestionAnswers().size()>0) {
					HashSet<QuestionAnswer> childrens = new HashSet<QuestionAnswer>();
					for(QuestionAnswerDto q : sDto.getQuestionAnswers()) {
						QuestionAnswer children = null;
						if(q.getId()!=null) {
							children= questionAnswerRepository.getOne(q.getId());
						}
						if(children == null) {
							children = new QuestionAnswer();
							children.setCreateDate(currentDate);
							children.setCreatedBy(currentUserName);
						}
						children.setQuestion(subQuestion);
						Answer answer = null;
						if(q.getAnswer() != null && q.getAnswer().getId() != null) {
							answer = answerRepository.getOne(q.getAnswer().getId());
						}
						if(answer == null) {
							answer = new Answer();
							answer.setCreateDate(currentDate);
							answer.setCreatedBy(currentUserName);
						}
						if(q.getAnswer() != null) {
							answer.setAnswer(q.getAnswer().getAnswer());	
						}						
						answer = answerRepository.save(answer);
						children.setAnswer(answer);
						
						children.setOrdinalNumber(q.getOrdinalNumberQuestionAnswer());
						children.setCorrect(q.isCorrect());
						childrens.add(children);
					}
					if(subQuestion.getQuestionAnswers()!=null) {
						subQuestion.getQuestionAnswers().clear();
						subQuestion.getQuestionAnswers().addAll(childrens);
					}else {
						subQuestion.setQuestionAnswers(childrens);
					}
				}else if(dto.getQuestionAnswers()==null || dto.getQuestionAnswers().size()<=0) {
					if(subQuestion.getQuestionAnswers() != null && subQuestion.getQuestionAnswers().size() > 0) {
						subQuestion.getQuestionAnswers().clear();
					}
				}
				
//				subQuestion.setQuestionAnswers(setListQuestionAnswers(sDto,parentQuestion,currentDate,currentUserName));
				
				subQuestions.add(subQuestion);
				
//				if(dto.getQuestionTopics() !=null && dto.getQuestionTopics().size()>0) {
//					HashSet<QuestionTopic> childrens = new HashSet<QuestionTopic>();
//					for(QuestionTopicDto q:dto.getQuestionTopics()) {
//						QuestionTopic children = null;
//						if(q.getId()!=null) {
//							children= questionTopicRepository.getOne(q.getId());
//						}
//						if(children == null) {
//							children = new QuestionTopic();
//							children.setCreateDate(currentDate);
//							children.setCreatedBy(currentUserName);
//						}
//						children.setQuestion(subQuestion);
//						if(q.getTopic() != null && q.getTopic().getId() != null) {
//							children.setTopic(topicRepository.getOne(q.getTopic().getId()));
//						}
//						childrens.add(children);
//					}
//					if(subQuestion.getQuestionTopics()!=null) {
//						subQuestion.getQuestionTopics().clear();
//						subQuestion.getQuestionTopics().addAll(childrens);
//					}else {
//						subQuestion.setQuestionTopics(childrens);
//					}
//				}else if(dto.getQuestionTopics()==null || dto.getQuestionTopics().size()<=0) {
//					if(subQuestion.getQuestionTopics() != null && subQuestion.getQuestionTopics().size() > 0) {
//						subQuestion.getQuestionTopics().clear();
//					}
//				}
			}
			if(parentQuestion.getSubQuestions()!=null) {
				for (Question previous : parentQuestion.getSubQuestions()) {
					if (previous.getId() != null && treeSave.retainedQuestionIds.contains(previous.getId())
							&& !subQuestions.contains(previous)) {
						// Keeping the old inverse membership until the owning FK
						// is flushed prevents orphanRemoval from deleting a move.
						subQuestions.add(previous);
						treeSave.movedFromParents.add(parentQuestion);
					}
				}
				parentQuestion.getSubQuestions().clear();
				parentQuestion.getSubQuestions().addAll(subQuestions);
			}else {
				parentQuestion.setSubQuestions(subQuestions);
			}
		}
	}
	
//	public ArrayList<QuestionAnswer> setListQuestionAnswers(QuestionDto dto,Question parentQuestion,LocalDateTime currentDate, String currentUserName) {
//		if(dto.getQuestionAnswers() != null && dto.getQuestionAnswers().size()>0) {
//			HashSet<QuestionAnswer> childrens = new HashSet<QuestionAnswer>();
//			for(QuestionAnswerDto q : dto.getQuestionAnswers()) {
//				QuestionAnswer children = null;
//				if(q.getId()!=null) {
//					children= questionAnswerRepository.getOne(q.getId());
//				}
//				if(children == null) {
//					children = new QuestionAnswer();
//					children.setCreateDate(currentDate);
//					children.setCreatedBy(currentUserName);
//				}
//				children.setQuestion(parentQuestion);
//				Answer answer = null;
//				if(q.getAnswer() != null && q.getAnswer().getId() != null) {
//					answer = answerRepository.getOne(q.getAnswer().getId());
//				}
//				if(answer == null) {
//					answer = new Answer();
//					answer.setCreateDate(currentDate);
//					answer.setCreatedBy(currentUserName);
//				}
//				if(q.getAnswer() != null) {
//					answer.setAnswer(q.getAnswer().getAnswer());
//				}
//				children.setAnswer(answer);
//				
//				childrens.add(children);
//			}
//			if(parentQuestion.getQuestionAnswers()!=null) {
//				parentQuestion.getQuestionAnswers().clear();
//				parentQuestion.getQuestionAnswers().addAll(childrens);
//			}else {
//				parentQuestion.setQuestionAnswers(childrens);
//			}
//		}else if(dto.getQuestionAnswers()==null || dto.getQuestionAnswers().size()<=0) {
//			if(parentQuestion.getQuestionAnswers() != null && parentQuestion.getQuestionAnswers().size() > 0) {
//				parentQuestion.getQuestionAnswers().clear();
//			}
//		}
//	}
	
	public String processText(String text) {
		if(text == null) return "";
		
		String ret = text;
		
		ret = ret.replaceAll("[\\[\\].\n\",:?'(){};-=/]", "");
		ret = ret.replaceAll("-", "");
		ret = ret.replaceAll("−", "");
		ret = ret.replaceAll("–", "");
		
		ret = ret.replaceAll("“", "");
		ret = ret.replaceAll("”", "");
		
		ret = ret.trim();
		ret = ret.toLowerCase();
		ret = ret.replaceAll("\\s{2,}", " ").trim();
		
		
		return ret;
	}

	@Override
	@Transactional
	public QuestionDto saveMaterial(QuestionDto dto) {
		
		QuestionDto ret = new QuestionDto();
		//tìm xem đã có cái material này chưa
		//tìm list theo user và parentId và questionType IELTS Vocab => tìm ra => không lưu vì có rồi
		if(checkDuplicate(dto)) {
			return ret = null;
		}
		
//		if(dto != null) {
			ret = saveForCurrentUser(dto);
//		}
		
		
		return ret;
	}
	
	public boolean checkDuplicate(QuestionDto searchDto) {
		boolean ret = false;

		String sqlCount = "select count(s.id) from Question s where (1=1) ";
		String whereClause = "";
		
		if(searchDto.getUserId() != null) {
			whereClause += " and s.user.id = :userId ";
		}
//		List<Long> ids = new ArrayList<Long>();
		
//		if(searchDto.getQuestionTopics() != null && searchDto.getQuestionTopics().size() > 0) {
//			List<Long> topicIds = new ArrayList<Long>();
//			for (QuestionTopicDto dto : searchDto.getQuestionTopics()) {
//				if(dto != null && dto.getTopic() != null && dto.getTopic().getId() != null) {
//					topicIds.add(dto.getTopic().getId());
//				}	
//			}
//			if(topicIds != null && topicIds.size() > 0) {
//				ids = questionTopicRepository.getListIdQuestionByListIdTopic(topicIds);
//				
//				if(ids != null && ids.size() > 0) {
//					whereClause += " and (s.id in :ids) ";
//				} 
//			}
//			
//		}
		
		if(searchDto.getParent() != null && searchDto.getParent().getId() != null) {
			whereClause += " and (s.parent.id = :parentId) ";
		}
		
		QuestionType questionType = null;
		if(searchDto.getQuestionType() != null && searchDto.getQuestionType().getId() !=null) {
			questionType = questionTypeRepository.getOne(searchDto.getQuestionType().getId());
			if(questionType != null && questionType.getId() != null) {
				whereClause += " and (s.questionType.id =:questionTypeId) ";
			}
		}
		
//		if (searchDto.getStatus() != 3) {
//			whereClause += "and (s.status =:status) ";
//		}
		
//		whereClause += "and (s.timeReviewd >= :lower and s.timeReviewd <= :upper) ";

		sqlCount += whereClause;
		
		
		Query qCount = manager.createQuery(sqlCount);
		
//		if(ids != null && ids.size() > 0) {
//			qCount.setParameter("ids", ids);
//		}
	
		if(searchDto.getParent() != null && searchDto.getParent().getId() != null) {
			qCount.setParameter("parentId", searchDto.getParent().getId());
		}
		
		if(questionType != null && questionType.getId() != null) {
			qCount.setParameter("questionTypeId", questionType.getId());
		}
		
//		qCount.setParameter("lower", searchDto.getLower());
//		
//		qCount.setParameter("upper", searchDto.getUpper());
		
		if(searchDto.getUserId() != null) {
			qCount.setParameter("userId", searchDto.getUserId());
		}
		
//		if(searchDto.getStatus() != 3) {
//			qCount.setParameter("status", searchDto.getStatus());
//		}
		
		Long numberResult = (Long) qCount.getSingleResult();
		
		if(numberResult > 0) {
			ret = true;
		}

//		Page<QuestionDto> page = new PageImpl<QuestionDto>(list, pageable, numberResult);
		return ret;
	}

	@Override
	public Page<QuestionUserDto> getStatisticQuestionUser(QuestionDto searchDto, int pageIndex, int pageSize) {
		if (pageIndex > 0)
			pageIndex = pageIndex - 1;
		else
			pageIndex = 0;
		Pageable pageable = new PageRequest(pageIndex, pageSize);

		String textSearch = searchDto.getTextSearch();
		
		String sqlUserId = "select DISTINCT (s.user.id) from Question s where s.user.id != null  ";
		Query qUserId = manager.createQuery(sqlUserId, Long.class);
		
		qUserId.setFirstResult((pageIndex) * pageSize);
		qUserId.setMaxResults(pageSize);
		
		List<QuestionUserDto> questionUserDtos = new ArrayList<QuestionUserDto>();

		String sqlCountAll = "select count(s.id) from Question s where (1=1)  and s.user.id = :userId and (s.questionType.id = 6)  ";
		String whereClause = "";
		
		Query qCountAll = manager.createQuery(sqlCountAll);
		
		List<Long> userIds =  qUserId.getResultList();
		for (Long userId : userIds) {
			QuestionUserDto item = new QuestionUserDto();
			
			User user = userRepository.getOne(userId);
			if(user != null && user.getId() != null) {
				item.setUsername(user.getUsername());	
				qCountAll.setParameter("userId", userId);
				
				Long numberOfWords = (Long) qCountAll.getSingleResult();
				
				item.setNumberOfWords(numberOfWords);
			}
			questionUserDtos.add(item);
		
		}
		
		Collections.sort(questionUserDtos, new sortByNumberOfWords());
		

		Page<QuestionUserDto> page = new PageImpl<QuestionUserDto>(questionUserDtos, pageable, questionUserDtos.size());
		return page;
	}
	
	public class sortByNumberOfWords implements Comparator<QuestionUserDto> {
		public int compare(QuestionUserDto a, QuestionUserDto b)
	    {
			return (int) (b.getNumberOfWords() - a.getNumberOfWords());	
	    }
	}
	
	
}
