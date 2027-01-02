package com.globits.richy.dto;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public class QuestionImportRowDto implements Serializable {

    private static final long serialVersionUID = 1L;

    private Integer rowNumber;
    private String word;
    private String pronounce;

    private String pronounceUk;
    private String pronounceUs;
    private String level;

    /*
     * Preview trả về frontend dùng firstLanguage.
     */
    private String firstLanguage;

    /*
     * Frontend confirm hiện đang gửi motherTongue.
     */
    private String motherTongue;

    private QuestionImportStatus status;
    private String message;

    private Boolean selected;
    private Boolean importable;

    private Long existingQuestionId;
    
    private Long selectedExistingQuestionId;
    private boolean canCreateNew;
    private boolean createNew;

    public boolean isCanCreateNew() {
        return canCreateNew;
    }

    public void setCanCreateNew(boolean canCreateNew) {
        this.canCreateNew = canCreateNew;
    }

    public boolean isCreateNew() {
        return createNew;
    }

    public void setCreateNew(boolean createNew) {
        this.createNew = createNew;
    }

    private List<QuestionImportCandidateDto> candidates =
            new ArrayList<QuestionImportCandidateDto>();
    
    public Long getSelectedExistingQuestionId() {
        return selectedExistingQuestionId;
    }

    public void setSelectedExistingQuestionId(
            Long selectedExistingQuestionId) {
        this.selectedExistingQuestionId = selectedExistingQuestionId;
    }

    public List<QuestionImportCandidateDto> getCandidates() {
        return candidates;
    }

    public void setCandidates(
            List<QuestionImportCandidateDto> candidates) {
        this.candidates = candidates;
    }

    public Integer getRowNumber() {
        return rowNumber;
    }

    public void setRowNumber(Integer rowNumber) {
        this.rowNumber = rowNumber;
    }

    public String getWord() {
        return word;
    }

    public void setWord(String word) {
        this.word = word;
    }

    public String getPronounceUk() { return pronounceUk; }
    public void setPronounceUk(String value) { this.pronounceUk = value; }
    public String getPronounceUs() { return pronounceUs; }
    public void setPronounceUs(String value) { this.pronounceUs = value; }

    public String getPronounce() {
        return pronounce;
    }

    public void setPronounce(String pronounce) {
        this.pronounce = pronounce;
    }

    public String getLevel() {
        return level;
    }

    public void setLevel(String level) {
        this.level = level;
    }

    public String getFirstLanguage() {
        return firstLanguage;
    }

    public void setFirstLanguage(String firstLanguage) {
        this.firstLanguage = firstLanguage;
    }

    public String getMotherTongue() {
        return motherTongue;
    }

    public void setMotherTongue(String motherTongue) {
        this.motherTongue = motherTongue;
    }

    public QuestionImportStatus getStatus() {
        return status;
    }

    public void setStatus(QuestionImportStatus status) {
        this.status = status;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public Boolean getSelected() {
        return selected;
    }

    public void setSelected(Boolean selected) {
        this.selected = selected;
    }

    public Boolean getImportable() {
        return importable;
    }

    public void setImportable(Boolean importable) {
        this.importable = importable;
    }

    public Long getExistingQuestionId() {
        return existingQuestionId;
    }

    public void setExistingQuestionId(Long existingQuestionId) {
        this.existingQuestionId = existingQuestionId;
    }
}
