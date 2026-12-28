package com.globits.richy.service;

import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Page;

import com.globits.richy.dto.QuestionDto;
import com.globits.richy.dto.VocabularyExportRowDto;
import com.globits.richy.dto.VocabularyBulkActionDto;
import com.globits.richy.dto.QuestionForGamesDto;
import com.globits.richy.dto.QuestionForTestsDto;
import com.globits.richy.dto.QuestionOnlyQuestionDto;
import com.globits.richy.dto.QuestionLevelDto;
import com.globits.richy.dto.QuestionUserDto;
import com.globits.richy.dto.QuizDto;
import com.globits.richy.question.ComprehensiveFindMistakes.StudyReview;

public interface QuestionService {
	public Page<QuestionDto> getPageObject(QuestionDto searchDto, int pageIndex, int pageSize);
	public Page<QuestionForGamesDto> getPageObjectForGames(QuestionDto searchDto, int pageIndex, int pageSize);
	public Page<QuestionForGamesDto> getPageObjectForDailyVocab(QuestionDto searchDto, int pageIndex, int pageSize);
	public Page<QuestionForTestsDto> getPageObjectForTests(QuestionDto searchDto, int pageIndex, int pageSize);
	public Page<QuestionOnlyQuestionDto> getPageObjectOnlyQuestion(QuestionDto searchDto, int pageIndex, int pageSize);
	public Page<QuestionDto> getPageObjectReverse(QuestionDto searchDto, int pageIndex, int pageSize);
	public List<QuestionDto> getListObject(QuestionDto searchDto, int pageIndex, int pageSize);
	public QuestionDto getObjectById(Long id);
	public Map<Long, StudyReview> reviewStudyMistakes(Long testId, Map<Long, String> submissions);
	public QuestionDto saveObject(QuestionDto dto);
	public QuestionDto saveForCurrentUser(QuestionDto dto);
	public com.globits.richy.dto.VocabularyUsageDto getVocabularyUsage();
	public Page<QuestionDto> getVocabularyPage(QuestionDto search, int page, int size);
	public Page<VocabularyExportRowDto> getVocabularyExportPage(QuestionDto search, int page, int size);
	public List<Long> getVocabularySelection(QuestionDto search);
	public int moveVocabularyCards(VocabularyBulkActionDto request);
	public int deleteVocabularyCards(VocabularyBulkActionDto request);
	public List<QuestionLevelDto> getFlashCardLevels(QuestionDto searchDto);
	public QuestionLevelDto updateFlashCardLevel(Long id, String level);
	public QuestionForTestsDto updateTestStatus(Long id, int status);
	public QuestionForTestsDto updateTestTitle(Long id, String title);
	public boolean deleteObject(Long id);
	
	public QuestionDto getRandomObject(int from, int to);
	
	public QuestionDto getRandomFlashCard(QuestionDto searchDto);
	
	public QuestionDto answerQuestion(QuestionDto dto);
	
	public QuestionDto answerQuestionCatechism(QuestionDto dto);
	
	public QuizDto getRandomFlashCardQuiz(QuizDto searchDto);
	
	public QuestionDto saveMaterial(QuestionDto searchDto);
	
	public Page<QuestionUserDto> getStatisticQuestionUser(QuestionDto searchDto,int pageIndex, int pageSize);

}
