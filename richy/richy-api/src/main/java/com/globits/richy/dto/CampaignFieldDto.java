package com.globits.richy.dto;

import java.util.ArrayList;
import java.util.List;

/** Deliberately excludes accounts, QR credentials and contact information. */
public class CampaignFieldDto {
    public CampaignDto campaign;
    public long serverTime;
    public String nextCursor;
    public boolean hasMore;
    public List<Garden> gardens = new ArrayList<>();

    public static class Participant {
        public Long id;
        public String saintName;
        public String fullName;
        public String primaryClassName;
        public List<String> classes = new ArrayList<>();
    }
    public static class Garden extends Participant {
        public long completedCount;
        public List<Color> colors = new ArrayList<>();
    }
    public static class Color {
        public String date;
        public String itemKey;
        public String paintColor;
    }
    public static class SheetWeek {
        public int week;
        public int weekCount;
        public List<String> dates = new ArrayList<>();
    }
    public static class Sheet extends SheetWeek {
        public List<Check> checks = new ArrayList<>();
        public Boolean prayerWritten;
    }
    public static class SheetPage extends SheetWeek {
        public List<WeeklySheet> sheets = new ArrayList<>();
        public Long total;
        public Long nextAfterId;
    }
    public static class WeeklySheet extends Participant {
        public List<Check> checks = new ArrayList<>();
        public Boolean prayerWritten;
        public String prayerText;
    }
    public static class Check {
        public String date;
        public String itemKey;
    }
    public static class ClassOption {
        public Long id;
        public String name;
        public Long parentId;
        public String code;
        public Integer schoolId;
    }
}
