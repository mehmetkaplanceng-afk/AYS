package com.example.ays.dto;

import com.example.ays.enums.MemberRole;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class RoleChangeRequest {

    @NotNull
    private MemberRole role;
}
