package com.globits.richy.service;

import java.util.List;

import org.springframework.data.domain.Page;
import com.globits.richy.dto.TopicDto;
import com.globits.richy.dto.VocabularyLessonBulkActionDto;
import com.globits.richy.dto.TopicForListAllDto;

public interface TopicService {
	List<Long> getLessonSelection(Long sourceCategoryId, String search);
	int moveLessons(Long sourceCategoryId, VocabularyLessonBulkActionDto request);
	int deleteUncategorizedLessons(VocabularyLessonBulkActionDto request);
	public Page<TopicDto> getPageObject(TopicDto searchDto, int pageIndex, int pageSize);
	public Page<TopicDto> getPageObjectForGames(TopicDto searchDto, int pageIndex, int pageSize);
	public List<TopicDto> getListObject();
	public List<TopicForListAllDto> getAllTopics(TopicDto searchDto);
	public TopicDto getObjectById(Long id);
	public TopicDto saveObject(TopicDto dto);
	boolean setLessonVisibility(Long id, boolean visible);
	public boolean deleteObject(Long id);
}
