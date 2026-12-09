package com.globits.richy.dto;

public final class TeachingPdfSession {
    public final Long ownerId;
    public final Long dayId;

    public TeachingPdfSession(Long ownerId, Long dayId) {
        this.ownerId = ownerId;
        this.dayId = dayId;
    }
}
