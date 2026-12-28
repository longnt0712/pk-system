package com.globits.richy.rest;

import java.util.Collections;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.annotation.Secured;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.globits.richy.dto.QuestionDto;
import com.globits.richy.dto.VocabularyExportRowDto;
import com.globits.richy.dto.QuestionForGamesDto;
import com.globits.richy.dto.QuestionForTestsDto;
import com.globits.richy.dto.QuestionImportConfirmDto;
import com.globits.richy.dto.QuestionImportPreviewDto;
import com.globits.richy.dto.QuestionImportResultDto;
import com.globits.richy.dto.QuestionOnlyQuestionDto;
import com.globits.richy.dto.QuestionLevelDto;
import com.globits.richy.dto.QuestionUserDto;
import com.globits.richy.dto.QuizDto;
import com.globits.richy.dto.VocabularyBulkActionDto;
import com.globits.richy.question.ComprehensiveFindMistakes.StudyReview;
import com.globits.richy.service.QuestionExcelImportService;
import com.globits.richy.service.QuestionService;
import com.globits.richy.service.impl.ReadingVocabularyService;
import com.globits.richy.dto.ReadingVocabularyLessonDto;

@RestController
@RequestMapping("/api/question")
public class RestQuestionController {

    @Autowired
    QuestionService service;

    @Autowired
    QuestionExcelImportService questionExcelImportService;

    @Autowired
    ReadingVocabularyService readingVocabularyService;

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/{testId}/vocabulary_lessons", method = RequestMethod.GET)
    public List<ReadingVocabularyLessonDto> getReadingVocabularyLessons(@PathVariable Long testId) {
        return readingVocabularyService.getLessons(testId);
    }

    @Secured({"ROLE_ADMIN"})
    @RequestMapping(value = "/{testId}/vocabulary_lessons", method = RequestMethod.PUT)
    public ResponseEntity<?> saveReadingVocabularyLessons(@PathVariable Long testId, @RequestBody List<Long> topicIds) {
        try {
            return ResponseEntity.ok(readingVocabularyService.saveLessons(testId, topicIds));
        } catch (IllegalArgumentException error) {
            return ResponseEntity.badRequest().body(Collections.singletonMap("message", error.getMessage()));
        }
    }

    @Secured({"ROLE_ADMIN"})
    @RequestMapping(value = "/vocabulary_lesson_options", method = RequestMethod.GET)
    public Page<ReadingVocabularyLessonDto> getReadingVocabularyOptions(@RequestParam Long categoryId,
            @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "1") int page) {
        return readingVocabularyService.getOptions(categoryId, search, page);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/vocabulary_usage", method = RequestMethod.GET)
    public com.globits.richy.dto.VocabularyUsageDto getVocabularyUsage() {
        return service.getVocabularyUsage();
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/vocabulary/get_page/{page}/{size}", method = RequestMethod.POST)
    public Page<QuestionDto> getVocabularyPage(@RequestBody QuestionDto search, @PathVariable int page, @PathVariable int size) {
        return service.getVocabularyPage(search, page, size);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/vocabulary/export/{page}/{size}", method = RequestMethod.POST)
    public Page<VocabularyExportRowDto> getVocabularyExportPage(@RequestBody QuestionDto search, @PathVariable int page, @PathVariable int size) {
        return service.getVocabularyExportPage(search, page, size);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/vocabulary/selection", method = RequestMethod.POST)
    public ResponseEntity<?> getVocabularySelection(@RequestBody QuestionDto search) {
        try {
            List<Long> ids = service.getVocabularySelection(search);
            return ResponseEntity.ok(ids);
        } catch (IllegalArgumentException error) {
            return ResponseEntity.badRequest().body(Collections.singletonMap("message", error.getMessage()));
        }
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/vocabulary/bulk/{action:move|delete}", method = RequestMethod.POST)
    public ResponseEntity<?> changeVocabularyCards(@PathVariable String action, @RequestBody VocabularyBulkActionDto request) {
        try {
            return ResponseEntity.ok("move".equals(action) ? service.moveVocabularyCards(request) : service.deleteVocabularyCards(request));
        } catch (IllegalArgumentException error) {
            return ResponseEntity.badRequest().body(Collections.singletonMap("message", error.getMessage()));
        } catch (IllegalStateException error) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Collections.singletonMap("message", error.getMessage()));
        } catch (DataIntegrityViolationException error) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Collections.singletonMap("message",
                    "Có dữ liệu đang được sử dụng hoặc vừa thay đổi. Chưa cập nhật thẻ nào."));
        }
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/get_page/{pageIndex}/{pageSize}", method = RequestMethod.POST)
    public Page<QuestionDto> getPage(
            @RequestBody QuestionDto searchDto,
            @PathVariable int pageIndex,
            @PathVariable int pageSize) {

        return service.getPageObject(searchDto, pageIndex, pageSize);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/get_page_for_games/{pageIndex}/{pageSize}", method = RequestMethod.POST)
    public Page<QuestionForGamesDto> getPageForGames(
            @RequestBody QuestionDto searchDto,
            @PathVariable int pageIndex,
            @PathVariable int pageSize) {

        return service.getPageObjectForGames(searchDto, pageIndex, pageSize);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/get_page_for_daily_vocab/{pageIndex}/{pageSize}", method = RequestMethod.POST)
    public Page<QuestionForGamesDto> getPageForDailyVocab(
            @RequestBody QuestionDto searchDto,
            @PathVariable int pageIndex,
            @PathVariable int pageSize) {

        return service.getPageObjectForDailyVocab(searchDto, pageIndex, pageSize);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/get_page_for_tests/{pageIndex}/{pageSize}", method = RequestMethod.POST)
    public Page<QuestionForTestsDto> getPageForTests(
            @RequestBody QuestionDto searchDto,
            @PathVariable int pageIndex,
            @PathVariable int pageSize) {

        return service.getPageObjectForTests(searchDto, pageIndex, pageSize);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/get_one/{id}", method = RequestMethod.GET)
    public QuestionDto getOne(@PathVariable Long id) {
        return service.getObjectById(id);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/{id}/study_mistakes", method = RequestMethod.POST)
    public Map<Long, StudyReview> reviewStudyMistakes(@PathVariable Long id, @RequestBody Map<Long, String> submissions) {
        return service.reviewStudyMistakes(id, submissions);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/save", method = RequestMethod.POST)
    public QuestionDto saveOne(@RequestBody QuestionDto searchDto) {
        return service.saveForCurrentUser(searchDto);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER", "ROLE_VIEWER"})
    @RequestMapping(value = "/get_flash_card_levels", method = RequestMethod.POST)
    public java.util.List<QuestionLevelDto> getFlashCardLevels(@RequestBody QuestionDto searchDto) {
        return service.getFlashCardLevels(searchDto);
    }

    @Secured({"ROLE_ADMIN"})
    @RequestMapping(value = "/update_level/{id}", method = RequestMethod.POST)
    public ResponseEntity<?> updateFlashCardLevel(
            @PathVariable Long id,
            @RequestBody QuestionLevelDto dto) {
        try {
            return ResponseEntity.ok(service.updateFlashCardLevel(id, dto.getLevel()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                    .body(Collections.singletonMap("message", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Collections.singletonMap("message", e.getMessage()));
        }
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/update_test_status/{id}/{status}", method = RequestMethod.POST)
    public ResponseEntity<?> updateTestStatus(
            @PathVariable Long id,
            @PathVariable int status) {
        try {
            return ResponseEntity.ok(service.updateTestStatus(id, status));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                    .body(Collections.singletonMap("message", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Collections.singletonMap("message", e.getMessage()));
        }
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/update_test_title/{id}", method = RequestMethod.POST)
    public ResponseEntity<?> updateTestTitle(@PathVariable Long id, @RequestBody QuestionForTestsDto dto) {
        try {
            return ResponseEntity.ok(service.updateTestTitle(id, dto == null ? null : dto.getTitle()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                    .body(Collections.singletonMap("message", e.getMessage()));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Collections.singletonMap("message", e.getMessage()));
        }
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/delete/{id}", method = RequestMethod.DELETE)
    public boolean saveOne(@PathVariable Long id) {
        return service.deleteObject(id);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/get_random/{from}/{to}", method = RequestMethod.GET)
    public QuestionDto getRandom(
            @PathVariable int from,
            @PathVariable int to) {

        return service.getRandomObject(from, to);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/get_random_flash_card", method = RequestMethod.POST)
    public QuestionDto getRandomFlashCard(@RequestBody QuestionDto searchDto) {
        return service.getRandomFlashCard(searchDto);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/get_random_flash_card_quiz", method = RequestMethod.POST)
    public QuizDto getRandomFlashCardQuiz(@RequestBody QuizDto searchDto) {
        return service.getRandomFlashCardQuiz(searchDto);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/save_material", method = RequestMethod.POST)
    public QuestionDto saveMaterial(@RequestBody QuestionDto dto) {
        return service.saveMaterial(dto);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/get_statistic_question_user/{pageIndex}/{pageSize}", method = RequestMethod.POST)
    public Page<QuestionUserDto> getStatisticQuestionUser(
            @RequestBody QuestionDto searchDto,
            @PathVariable int pageIndex,
            @PathVariable int pageSize) {

        return service.getStatisticQuestionUser(searchDto, pageIndex, pageSize);
    }

    @Secured({"ROLE_ADMIN", "ROLE_USER"})
    @RequestMapping(value = "/get_page_only_question/{pageIndex}/{pageSize}", method = RequestMethod.POST)
    public Page<QuestionOnlyQuestionDto> getPageOnlyQuestion(
            @RequestBody QuestionDto searchDto,
            @PathVariable int pageIndex,
            @PathVariable int pageSize) {

        return service.getPageObjectOnlyQuestion(searchDto, pageIndex, pageSize);
    }

    @Secured({"ROLE_ADMIN"})
    @RequestMapping(
            value = "/import_excel/preview",
            method = RequestMethod.POST,
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<?> previewExcelImport(
            @RequestParam("file") MultipartFile file,
            @RequestParam("topicId") Long topicId) {

        try {
            QuestionImportPreviewDto result =
                    questionExcelImportService.preview(file, topicId);

            return ResponseEntity.ok(result);

        } catch (IllegalArgumentException e) {

            Map<String, String> error =
                    Collections.singletonMap("message", e.getMessage());

            return ResponseEntity
                    .status(HttpStatus.UNPROCESSABLE_ENTITY)
                    .body(error);

        } catch (Exception e) {

            Map<String, String> error =
                    Collections.singletonMap(
                            "message",
                            "Không thể đọc file Excel"
                    );

            return ResponseEntity
                    .status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(error);
        }
    }

    @Secured({"ROLE_ADMIN"})
    @RequestMapping(
            value = "/import_excel/confirm",
            method = RequestMethod.POST,
            consumes = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<?> confirmExcelImport(
            @RequestBody QuestionImportConfirmDto dto) {

        try {
            QuestionImportResultDto result =
                    questionExcelImportService.confirm(dto);

            return ResponseEntity.ok(result);

        } catch (IllegalArgumentException e) {

            Map<String, String> error =
                    Collections.singletonMap("message", e.getMessage());

            return ResponseEntity
                    .status(HttpStatus.UNPROCESSABLE_ENTITY)
                    .body(error);

        } catch (Exception e) {

            Map<String, String> error =
                    Collections.singletonMap(
                            "message",
                            "Import không thành công"
                    );

            return ResponseEntity
                    .status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(error);
        }
    }
}
