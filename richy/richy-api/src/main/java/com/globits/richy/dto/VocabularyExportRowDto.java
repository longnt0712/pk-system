package com.globits.richy.dto;

/** Scalar projection so exporting a page never initializes answers or lesson links. */
public class VocabularyExportRowDto {
    public final Long id;
    public final String question;
    public final String pronounce;
    public final String pronounceUk;
    public final String pronounceUs;
    public final String motherTongue;
    public final String level;

    public VocabularyExportRowDto(Long id, String question, String pronounce, String motherTongue, String level,
            String pronounceUk, String pronounceUs) {
        this.id = id;
        this.question = question;
        this.pronounce = pronounce;
        this.pronounceUk = pronounceUk;
        this.pronounceUs = pronounceUs;
        this.motherTongue = motherTongue;
        this.level = level;
    }
}
