package com.globits.richy.service;

import java.util.List;

import org.springframework.data.domain.Page;

import com.globits.richy.dto.LearningDraftDto;
import com.globits.richy.dto.TestResultDto;
import com.globits.richy.dto.TestResultStudyCalendarItemDto;

public interface TestResultService {
	public Page<TestResultDto> getPageObject(TestResultDto searchDto, int pageIndex, int pageSize);
	public List<TestResultDto> getRanking(TestResultDto searchDto);
	public List<TestResultStudyCalendarItemDto> getStudyCalendar(TestResultDto searchDto);
	public List<TestResultDto> getListObject(TestResultDto searchDto, int pageIndex, int pageSize);
	public TestResultDto getObjectById(Long id);
	public TestResultDto saveObject(TestResultDto dto);
	public TestResultDto saveWritingFeedback(Long id, TestResultDto dto);
	public boolean deleteObject(Long id);
	public int deleteObjects(List<Long> ids);
	public List<LearningDraftDto> getLearningDrafts();
	public List<LearningDraftDto> getAssignmentDrafts(Long taskId);
	public LearningDraftDto saveLearningDraft(LearningDraftDto dto);
	public boolean deleteLearningDraft(LearningDraftDto dto);
}
