package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ParentAuthResponse {
    private java.util.UUID sessionId;
    private String token;
    private String refreshToken;
    private String role; // always "PARENT"
    private Long parentId;
    private String name;
    private String phone;
    private String preferredLanguage;
    private List<LinkedStudentInfo> students;
}
