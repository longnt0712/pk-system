package com.globits.richy.dto;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;


import org.joda.time.LocalDateTime;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import com.globits.richy.domain.Question;
import com.globits.richy.domain.QuestionAnswer;
import com.globits.richy.domain.QuestionTopic;
import com.globits.richy.question.ComprehensiveFindMistakes;
import com.globits.security.domain.User;
import com.globits.security.dto.UserDto;

public class QuestionDto implements Serializable  {
	private Long id;
	private String question;
	private Integer ordinalNumber;
	private QuestionTypeDto questionType;
	private List<QuestionAnswerDto> questionAnswers;
	private List<QuestionTopicDto> questionTopics;
	private String textSearch;
	
	private String answerText;
	private boolean result;
	private String wrongText;
	private String correctText;
	private String description;
	private int type = 1;//1: flash_card
	private String pronounce;

	private String pronounceUk;
	private boolean suppliedUk;
	private String pronounceUs;
	private boolean suppliedUs;
	private String videoUrl;
	private Integer videoTimeSeconds;
	private Integer videoAnswerSeconds;
	public Integer getVideoAnswerSeconds() { return videoAnswerSeconds; }
	public void setVideoAnswerSeconds(Integer videoAnswerSeconds) { this.videoAnswerSeconds = videoAnswerSeconds; }

	public String getVideoUrl() { return videoUrl; }
	public void setVideoUrl(String videoUrl) { this.videoUrl = videoUrl; }
	public Integer getVideoTimeSeconds() { return videoTimeSeconds; }
	public void setVideoTimeSeconds(Integer videoTimeSeconds) { this.videoTimeSeconds = videoTimeSeconds; }
	private Boolean listeningTest;
	private String testFormat;
	private Long testFolderId;
	private TestFolderDto testFolder;
	private boolean withoutTestFolder;
	private boolean includeSubfolders = true;
	private boolean readingLibrary;
	private String testSort;
	public boolean isReadingLibrary() { return readingLibrary; }
	public void setReadingLibrary(boolean value) { readingLibrary = value; }
	public String getTestSort() { return testSort; }
	public void setTestSort(String value) { testSort = value; }
	public Long getTestFolderId() { return testFolderId; }
	public void setTestFolderId(Long value) { testFolderId = value; }
	public TestFolderDto getTestFolder() { return testFolder; }
	public void setTestFolder(TestFolderDto value) { testFolder = value; }
	public boolean isWithoutTestFolder() { return withoutTestFolder; }
	public void setWithoutTestFolder(boolean value) { withoutTestFolder = value; }
	public boolean isIncludeSubfolders() { return includeSubfolders; }
	public void setIncludeSubfolders(boolean value) { includeSubfolders = value; }
	private String level;
	private int status = 3;//1: chưa thuộc; 2: đã thuộc; 3: tat ca; 4: quan trong
	private String examples;
	
	private int timeReviewd = 0;
	
	private int correctAnswer = 0;
	
	private int wrongAnswer = 0;
	
	private int upper = 0;
	private int lower = 3;
	
	private LocalDateTime createDate;
	private LocalDateTime modifiedDate;
	
	private int flashCardMode = 0;
	private String author;
	private int countWords = 0;
	private String title;
	private QuestionDto parent;
	private boolean showChildren = false;
	
	private List<QuestionDto> subQuestions;
	
	private boolean isAnswered = false;
	private boolean isNeedReview = false;
	
	private String motherTongue;
	private String username;
	private boolean showDetail = false;
	
	private UserDto user;
	
	private Long userId;
	private Long topicOwnerUserId;
	private Long topicCategoryId;
	private Long topicId;
	private boolean withoutTopics;
	
	private List<QuestionDto> questions = new ArrayList<QuestionDto>(); 
	private int numberOfAnswers = 4;
	private Long numberOfWords;
	private Integer website;//1: church; 1: richy; 2: shop crocs; 5: clothes
	
	private String message;
	private boolean findExactWord = true;

	public Boolean getListeningTest() {
		return listeningTest;
	}

	public void setListeningTest(Boolean listeningTest) {
		this.listeningTest = listeningTest;
	}
	public String getTestFormat() {
		return testFormat;
	}
	public void setTestFormat(String testFormat) {
		this.testFormat = testFormat;
	}
	
	public boolean isFindExactWord() {
		return findExactWord;
	}
	public void setFindExactWord(boolean findExactWord) {
		this.findExactWord = findExactWord;
	}
	public Integer getWebsite() {
		return website;
	}
	public void setWebsite(Integer website) {
		this.website = website;
	}
	public String getLevel() {
		return level;
	}
	public void setLevel(String level) {
		this.level = level;
	}
	public String getMessage() {
		return message;
	}
	public void setMessage(String message) {
		this.message = message;
	}
	public Long getNumberOfWords() {
		return numberOfWords;
	}
	public void setNumberOfWords(Long numberOfWords) {
		this.numberOfWords = numberOfWords;
	}
	public List<QuestionDto> getQuestions() {
		return questions;
	}
	public void setQuestions(List<QuestionDto> questions) {
		this.questions = questions;
	}
	public int getNumberOfAnswers() {
		return numberOfAnswers;
	}
	public void setNumberOfAnswers(int numberOfAnswers) {
		this.numberOfAnswers = numberOfAnswers;
	}
	public Long getUserId() {
		return userId;
	}
	public void setUserId(Long userId) {
		this.userId = userId;
	}
	public Long getTopicOwnerUserId() {
		return topicOwnerUserId;
	}
	public void setTopicOwnerUserId(Long topicOwnerUserId) {
		this.topicOwnerUserId = topicOwnerUserId;
	}
	public Long getTopicCategoryId() {
		return topicCategoryId;
	}
	public void setTopicCategoryId(Long topicCategoryId) {
		this.topicCategoryId = topicCategoryId;
	}
	public Long getTopicId() {
		return topicId;
	}
	public void setTopicId(Long topicId) {
		this.topicId = topicId;
	}
	public boolean isWithoutTopics() { return withoutTopics; }
	public void setWithoutTopics(boolean withoutTopics) { this.withoutTopics = withoutTopics; }
	public UserDto getUser() {
		return user;
	}
	public void setUser(UserDto user) {
		this.user = user;
	}
	public boolean isShowDetail() {
		return showDetail;
	}
	public void setShowDetail(boolean showDetail) {
		this.showDetail = showDetail;
	}
	public String getUsername() {
		return username;
	}
	public void setUsername(String username) {
		this.username = username;
	}
	public String getMotherTongue() {
		return motherTongue;
	}
	public void setMotherTongue(String motherTongue) {
		this.motherTongue = motherTongue;
	}
	public boolean isAnswered() {
		return isAnswered;
	}
	public void setAnswered(boolean isAnswered) {
		this.isAnswered = isAnswered;
	}
	public boolean isNeedReview() {
		return isNeedReview;
	}
	public void setNeedReview(boolean isNeedReview) {
		this.isNeedReview = isNeedReview;
	}
	public boolean isShowChildren() {
		return showChildren;
	}
	public void setShowChildren(boolean showChildren) {
		this.showChildren = showChildren;
	}
	public List<QuestionDto> getSubQuestions() {
		return subQuestions;
	}
	public void setSubQuestions(List<QuestionDto> subQuestions) {
		this.subQuestions = subQuestions;
	}
	
	public QuestionDto getParent() {
		return parent;
	}
	public void setParent(QuestionDto parent) {
		this.parent = parent;
	}
	public LocalDateTime getModifiedDate() {
		return modifiedDate;
	}
	public void setModifiedDate(LocalDateTime modifiedDate) {
		this.modifiedDate = modifiedDate;
	}
	public String getTitle() {
		return title;
	}
	public void setTitle(String title) {
		this.title = title;
	}
	public int getCountWords() {
		return countWords;
	}
	public void setCountWords(int countWords) {
		this.countWords = countWords;
	}
	
	public String getAuthor() {
		return author;
	}
	public void setAuthor(String author) {
		this.author = author;
	}
	public int getFlashCardMode() {
		return flashCardMode;
	}
	public void setFlashCardMode(int flashCardMode) {
		this.flashCardMode = flashCardMode;
	}
	public int getUpper() {
		return upper;
	}
	public void setUpper(int upper) {
		this.upper = upper;
	}
	public int getLower() {
		return lower;
	}
	public void setLower(int lower) {
		this.lower = lower;
	}
	public int getTimeReviewd() {
		return timeReviewd;
	}
	public void setTimeReviewd(int timeReviewd) {
		this.timeReviewd = timeReviewd;
	}
	public int getCorrectAnswer() {
		return correctAnswer;
	}
	public void setCorrectAnswer(int correctAnswer) {
		this.correctAnswer = correctAnswer;
	}
	public int getWrongAnswer() {
		return wrongAnswer;
	}
	public void setWrongAnswer(int wrongAnswer) {
		this.wrongAnswer = wrongAnswer;
	}
	public int getStatus() {
		return status;
	}
	public void setStatus(int status) {
		this.status = status;
	}
	public String getDescription() {
		return description;
	}
	public void setDescription(String description) {
		this.description = description;
	}
	
	public String getPronounceUk() { return pronounceUk; }
	public void setPronounceUk(String value) { this.pronounceUk = value; suppliedUk = true; }
	public boolean hasPronounceUk() { return suppliedUk; }
	public String getPronounceUs() { return pronounceUs; }
	public void setPronounceUs(String value) { this.pronounceUs = value; suppliedUs = true; }
	public boolean hasPronounceUs() { return suppliedUs; }

	public String getPronounce() {
		return pronounce;
	}
	public void setPronounce(String pronounce) {
		this.pronounce = pronounce;
	}
	public int getType() {
		return type;
	}
	public void setType(int type) {
		this.type = type;
	}
	public Long getId() {
		return id;
	}
	public void setId(Long id) {
		this.id = id;
	}
	public String getCorrectText() {
		return correctText;
	}
	public void setCorrectText(String correctText) {
		this.correctText = correctText;
	}
	public String getWrongText() {
		return wrongText;
	}
	public void setWrongText(String wrongText) {
		this.wrongText = wrongText;
	}
	public boolean isResult() {
		return result;
	}
	public void setResult(boolean result) {
		this.result = result;
	}
	public String getAnswerText() {
		return answerText;
	}
	public void setAnswerText(String answerText) {
		this.answerText = answerText;
	}
	public String getTextSearch() {
		return textSearch;
	}
	public void setTextSearch(String textSearch) {
		this.textSearch = textSearch;
	}
	public String getQuestion() {
		return question;
	}
	public void setQuestion(String question) {
		this.question = question;
	}
	public Integer getOrdinalNumber() {
		return ordinalNumber;
	}
	public void setOrdinalNumber(Integer ordinalNumber) {
		this.ordinalNumber = ordinalNumber;
	}
	public QuestionTypeDto getQuestionType() {
		return questionType;
	}
	public void setQuestionType(QuestionTypeDto questionType) {
		this.questionType = questionType;
	}
	public List<QuestionAnswerDto> getQuestionAnswers() {
		return questionAnswers;
	}
	public void setQuestionAnswers(List<QuestionAnswerDto> questionAnswers) {
		this.questionAnswers = questionAnswers;
	}
	public String getExamples() {
		return examples;
	}
	public void setExamples(String examples) {
		this.examples = examples;
	}
	public List<QuestionTopicDto> getQuestionTopics() {
		return questionTopics;
	}
	public void setQuestionTopics(List<QuestionTopicDto> questionTopics) {
		this.questionTopics = questionTopics;
	}
	
	public LocalDateTime getCreateDate() {
		return createDate;
	}
	public void setCreateDate(LocalDateTime createDate) {
		this.createDate = createDate;
	}
	public QuestionDto() {
		super();
	}
	public QuestionDto(Question domain) {
		this.id = domain.getId();
		this.question = domain.getQuestion();
		this.ordinalNumber = domain.getOrdinalNumber();
		this.type = domain.getType();
		this.description = domain.getDescription();
		this.pronounce = domain.getPronounce();
		setPronounceUk(domain.getPronounceUk());
		setPronounceUs(domain.getPronounceUs());
		this.videoUrl = domain.getVideoUrl();
		this.videoTimeSeconds = domain.getVideoTimeSeconds();
		this.videoAnswerSeconds = domain.getVideoAnswerSeconds();
		this.level = domain.getLevel();
		this.status = domain.getStatus();
		this.examples = domain.getExamples();
		this.timeReviewd = domain.getTimeReviewd();
		this.correctAnswer = domain.getCorrectAnswer();
		this.wrongAnswer = domain.getWrongAnswer();
		this.createDate = domain.getCreateDate();
		this.countWords = domain.getCountWords();
		this.author = domain.getAuthor();
		this.title = domain.getTitle();
		this.modifiedDate = domain.getModifyDate();
		this.motherTongue = domain.getMotherTongue();
		this.website = domain.getWebsite();
		this.testFormat = domain.getTestFormat();
		if (domain.getTestFolder() != null) {
			this.testFolderId = domain.getTestFolder().getId();
			this.testFolder = new TestFolderDto(domain.getTestFolder());
		}
		if(domain.getUser() != null && domain.getUser().getId() != null) {
			this.user = new UserDto();
			this.user.setId(domain.getUser().getId());
		}
		if(domain.getParent() != null && domain.getParent().getId() != null) {
			this.parent = new QuestionDto();
			this.parent.setId(domain.getParent().getId());
			this.parent.setQuestion(domain.getParent().getQuestion());
//			dto.setTitle(domain.getTitle());
//			dto.setAuthor(domain.getAuthor());
//			dto.setDescription(domain.getDescription());
//			dto.setPronounce(domain.getPronounce());
//			dto.setStatus(domain.getStatus());
			this.parent.setType(domain.getParent().getType());
//			dto.setOrdinalNumber(domain.getOrdinalNumber());
			if(domain.getParent().getQuestionType() != null && domain.getParent().getQuestionType().getId() != null) {
				this.parent.setQuestionType(new QuestionTypeDto(domain.getParent().getQuestionType()));
			}
			this.parent.setQuestionType(questionType);
//			this.parent.setParent(dto);
		}
		
		if(domain.getQuestionType() != null) {
			this.questionType = new QuestionTypeDto(domain.getQuestionType());
		}
//		if(domain.getSubQuestions()!=null && domain.getSubQuestions().size()>0) {
//			ArrayList<QuestionDto> subQuestions =new ArrayList<QuestionDto>();
//			for(Question q: domain.getSubQuestions()) {
//				QuestionDto sDto = new QuestionDto();
//				sDto.setDescription(q.getDescription());
//				sDto.setId(q.getId());
//				sDto.setQuestion(q.getQuestion());
//				sDto.setTitle(q.getTitle());
//				sDto.setOrdinalNumber(q.getOrdinalNumber());
//				if(q.getQuestionType() != null && q.getQuestionType().getId() != null) {
//					sDto.setQuestionType(new QuestionTypeDto(q.getQuestionType()));
//				}
//				
//				if(q.getQuestionAnswers() != null && q.getQuestionAnswers().size() > 0) {
//					sDto.setQuestionAnswers(new ArrayList<QuestionAnswerDto>());
//					List<QuestionAnswerDto> ret = new ArrayList<QuestionAnswerDto>();
//					for (QuestionAnswer item : q.getQuestionAnswers()) {
//						ret.add(new QuestionAnswerDto(item));
//					}
//					sDto.getQuestionAnswers().addAll(ret);
//					
//				}
//				subQuestions.add(sDto);
//				Collections.sort(subQuestions, new sortByOrdinalNumber());
//			}
//			this.setSubQuestions(subQuestions);
//		}
		this.setSubQuestions(setListSubQuestions(domain));
		
		
		
		
		if(domain.getQuestionAnswers() != null && domain.getQuestionAnswers().size() > 0) {
			this.questionAnswers = new ArrayList<QuestionAnswerDto>();
			List<QuestionAnswerDto> ret = new ArrayList<QuestionAnswerDto>();
			for (QuestionAnswer item : domain.getQuestionAnswers()) {
				ret.add(toQuestionAnswer(item));
			}
			
			QuestionAnswerDto qad = new QuestionAnswerDto();
			
			Collections.sort(ret, new sortByOrdinalNumberQuestionAnswer());
			
			this.questionAnswers.addAll(ret);
		}
		if(domain.getQuestionTopics() != null && domain.getQuestionTopics().size() > 0) {
			this.questionTopics = new ArrayList<QuestionTopicDto>();
			List<QuestionTopicDto> ret = new ArrayList<QuestionTopicDto>();
			for (QuestionTopic item : domain.getQuestionTopics()) {
				ret.add(new QuestionTopicDto(item));
			}
			this.questionTopics.addAll(ret);
		}
		
	}

	public class sortByOrdinalNumber implements Comparator<QuestionDto> {
		public int compare(QuestionDto a, QuestionDto b)
	    {
			if(a.ordinalNumber != null && b.ordinalNumber != null)
	        return a.ordinalNumber - b.ordinalNumber;
			else return 0;
	    }
	}
	
	public class sortByOrdinalNumberQuestionAnswer implements Comparator<QuestionAnswerDto> {
		public int compare(QuestionAnswerDto a, QuestionAnswerDto b)
	    {
	        return a.ordinalNumberQuestionAnswer - b.ordinalNumberQuestionAnswer;
	    }
	}
	
	private QuestionAnswerDto toQuestionAnswer(QuestionAnswer answer) {
		if (ComprehensiveFindMistakes.isMistakeSlot(answer.getQuestion())) {
			Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
			boolean admin = authentication != null && authentication.getAuthorities().stream()
					.anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
			if (!admin) {
				QuestionAnswerDto slot = new QuestionAnswerDto();
				slot.setId(answer.getId());
				slot.setOrdinalNumberQuestionAnswer(answer.getOrdinalNumber());
				return slot;
			}
		}
		return new QuestionAnswerDto(answer);
	}

	public ArrayList<QuestionDto> setListSubQuestions(Question domain) {
		if(domain.getSubQuestions()!=null && domain.getSubQuestions().size()>0) {
			ArrayList<QuestionDto> subQuestions =new ArrayList<QuestionDto>();
			for(Question q: domain.getSubQuestions()) {
				QuestionDto sDto = new QuestionDto();
				sDto.setDescription(q.getDescription());
				sDto.setId(q.getId());
				sDto.setQuestion(q.getQuestion());
				sDto.setTitle(q.getTitle());
				sDto.setPronounce(q.getPronounce());
				sDto.setPronounceUk(q.getPronounceUk());
				sDto.setPronounceUs(q.getPronounceUs());
				sDto.setVideoUrl(q.getVideoUrl());
				sDto.setVideoTimeSeconds(q.getVideoTimeSeconds());
				sDto.setOrdinalNumber(q.getOrdinalNumber());
				sDto.setMotherTongue(q.getMotherTongue());
				sDto.setLevel(q.getLevel());
				if(q.getQuestionType() != null && q.getQuestionType().getId() != null) {
					sDto.setQuestionType(new QuestionTypeDto(q.getQuestionType()));
				}
				
				sDto.setType(q.getType());
				
				if(q.getParent() != null) {
					QuestionDto d = new QuestionDto();
					d.setId(q.getParent().getId());
					d.setQuestion(q.getParent().getQuestion());
					d.setType(q.getParent().getType());
					
					if(q.getParent().getQuestionType() != null && q.getParent().getQuestionType().getId() != null) {
						d.setQuestionType(new QuestionTypeDto(q.getParent().getQuestionType()));
					}
					
					sDto.setParent(d);
				}
				
				if(q.getQuestionAnswers() != null && q.getQuestionAnswers().size() > 0) {
					sDto.setQuestionAnswers(new ArrayList<QuestionAnswerDto>());
					List<QuestionAnswerDto> ret = new ArrayList<QuestionAnswerDto>();
					for (QuestionAnswer item : q.getQuestionAnswers()) {
						ret.add(toQuestionAnswer(item));
					}
					sDto.getQuestionAnswers().addAll(ret);
					
				}
				
				if(q.getQuestionTopics() != null && q.getQuestionTopics().size() > 0) {
					sDto.questionTopics = new ArrayList<QuestionTopicDto>();
					List<QuestionTopicDto> ret = new ArrayList<QuestionTopicDto>();
					for (QuestionTopic item : q.getQuestionTopics()) {
						ret.add(new QuestionTopicDto(item));
					}
					sDto.questionTopics.addAll(ret);
				}
				
				
				
				sDto.setSubQuestions(setListSubQuestions(q));
				
				subQuestions.add(sDto);
				Collections.sort(subQuestions, new sortByOrdinalNumber());			
			}
			
			return subQuestions;
		}
		return null;
	}
}
