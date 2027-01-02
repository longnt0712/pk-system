package com.globits.richy.dto;

import java.io.Serializable;

public class QuestionImportExistingDto implements Serializable {

    private static final long serialVersionUID = 1L;

    private Long id;
    private String question;
    private String pronounce;

    private String pronounceUk;
    private String pronounceUs;
    private String motherTongue;
    private String level;

    public QuestionImportExistingDto(Long id, String question, String pronounce, String motherTongue, String level,
            String pronounceUk, String pronounceUs) {
        this(id, question, pronounce, motherTongue, level);
        this.pronounceUk = pronounceUk;
        this.pronounceUs = pronounceUs;
    }

    public QuestionImportExistingDto() {
    }

    public QuestionImportExistingDto(
            Long id,
            String question,
            String pronounce,
            String motherTongue,
            String level) {

        this.id = id;
        this.question = question;
        this.pronounce = pronounce;
        this.motherTongue = motherTongue;
        this.level = level;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getQuestion() {
        return question;
    }

    public void setQuestion(String question) {
        this.question = question;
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

    public String getMotherTongue() {
        return motherTongue;
    }

    public void setMotherTongue(String motherTongue) {
        this.motherTongue = motherTongue;
    }

    public String getLevel() {
        return level;
    }

    public void setLevel(String level) {
        this.level = level;
    }
}
