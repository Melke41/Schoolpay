package com.schoolpay.util;

import java.util.*;

public class EthiopiaRegions {

    public static final Map<String, List<String>> REGIONS_WITH_CITIES = new LinkedHashMap<>();

    static {
        REGIONS_WITH_CITIES.put("Addis Ababa", Arrays.asList(
            "Addis Ababa"
        ));
        REGIONS_WITH_CITIES.put("Oromia", Arrays.asList(
            "Adama", "Jimma", "Bishoftu", "Shashamane",
            "Nekemte", "Ambo", "Asella", "Harar",
            "Dire Dawa", "Robe"
        ));
        REGIONS_WITH_CITIES.put("Amhara", Arrays.asList(
            "Bahir Dar", "Gondar", "Dessie", "Kombolcha",
            "Debre Birhan", "Debre Markos", "Woldia",
            "Lalibela"
        ));
        REGIONS_WITH_CITIES.put("SNNPR", Arrays.asList(
            "Hawassa", "Arba Minch", "Alaba", "Wolaita Sodo",
            "Dilla", "Hosaena", "Butajira", "Yirgalem"
        ));
        REGIONS_WITH_CITIES.put("Tigray", Arrays.asList(
            "Mekelle", "Axum", "Adwa", "Shire",
            "Adigrat"
        ));
        REGIONS_WITH_CITIES.put("Somali", Arrays.asList(
            "Jijiga", "Gode", "Kebri Dahar"
        ));
        REGIONS_WITH_CITIES.put("Afar", Arrays.asList(
            "Semera", "Logiya", "Asaita"
        ));
        REGIONS_WITH_CITIES.put("Benishangul-Gumuz", Arrays.asList(
            "Assosa", "Metekel", "Kamashi"
        ));
        REGIONS_WITH_CITIES.put("Gambela", Arrays.asList(
            "Gambela"
        ));
        REGIONS_WITH_CITIES.put("Harari", Arrays.asList(
            "Harar"
        ));
        REGIONS_WITH_CITIES.put("Dire Dawa", Arrays.asList(
            "Dire Dawa"
        ));
        REGIONS_WITH_CITIES.put("Sidama", Arrays.asList(
            "Hawassa", "Aleta Wondo", "Yirgalem"
        ));
        REGIONS_WITH_CITIES.put("South West Ethiopia", Arrays.asList(
            "Bonga", "Mizan Teferi", "Tepi"
        ));
    }

    public static List<String> getAllRegions() {
        return new ArrayList<>(REGIONS_WITH_CITIES.keySet());
    }

    public static List<String> getCitiesForRegion(String region) {
        if (region == null) {
            return new ArrayList<>();
        }
        return REGIONS_WITH_CITIES.getOrDefault(region.trim(), new ArrayList<>());
    }

    public static boolean isValidRegion(String region) {
        if (region == null) {
            return false;
        }
        return REGIONS_WITH_CITIES.containsKey(region.trim());
    }
}
