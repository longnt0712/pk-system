package com.globits.richy.dto;

/** Scalar projection so exporting a page never initializes answers or lesson links. */
public class VocabularyExportRowDto {
    public final Long id;
    public final String question;
    public final String pronounce;
    public final String motherTongue;
    public final String level;

    public VocabularyExportRowDto(Long id, String question, String pronounce, String motherTongue, String level) {
        this.id = id;
        this.question = question;
        this.pronounce = pronounce;
        this.motherTongue = motherTongue;
        this.level = level;
    }
}
