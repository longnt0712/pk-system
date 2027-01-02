package com.globits.richy.dto;

import java.io.Serializable;

public class QuestionImportCandidateDto implements Serializable {

    private static final long serialVersionUID = 1L;

    private Long id;
    private String word;
    private String pronounce;

    private String pronounceUk;
    private String pronounceUs;
    private String motherTongue;
    private String level;
    private Boolean alreadyInTopic;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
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

    public Boolean getAlreadyInTopic() {
        return alreadyInTopic;
    }

    public void setAlreadyInTopic(Boolean alreadyInTopic) {
        this.alreadyInTopic = alreadyInTopic;
    }
}
