package com.schoolpay.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@lombok.ToString(onlyExplicitlyIncluded = true)
@NoArgsConstructor
@AllArgsConstructor
public class ParentLoginRequest {

    @NotBlank(message = "Phone is required")
    private String phone;

    @NotBlank(message = "PIN is required")
    @Size(min = 4, max = 4, message = "PIN must be 4 digits")
    @Pattern(regexp = "\\d{4}", message = "PIN must be 4 digits")
    private String pin;
    @Size(max=40) private String recoveryCode;

    public ParentLoginRequest(String phone,String pin){ this(phone,pin,null); }
}
