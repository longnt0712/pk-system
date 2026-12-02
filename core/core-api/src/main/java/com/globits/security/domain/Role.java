package com.globits.security.domain;

import javax.persistence.Column;
import javax.persistence.Entity;
import javax.persistence.Table;
import javax.persistence.Transient;
import javax.validation.constraints.Size;
import javax.xml.bind.annotation.XmlRootElement;

import org.springframework.security.core.GrantedAuthority;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

import com.globits.core.domain.BaseObject;

@XmlRootElement
@Table(name = "tbl_role")
@Entity
public class Role extends BaseObject implements GrantedAuthority {

    private static final List<String> EDUCATION_MANAGEMENT_ROLES = Collections.unmodifiableList(Arrays.asList(
            "ROLE_EDUCATION_MANAGEMENT", "ROLE_EDUCATION_MANAGERMENT",
            "ROLE_TRUONG_XU_DOAN", "ROLE_DOAN_PHO_QUAN_TRI", "ROLE_DOAN_PHO_HUAN_LUYEN",
            "ROLE_THU_KY", "ROLE_THU_QUY"));

    public static List<String> educationManagementRoleNames() { return EDUCATION_MANAGEMENT_ROLES; }

    public static boolean grants(String assignedRole, String requiredRole) {
        String required = canonicalName(requiredRole);
        return required != null && (Objects.equals(canonicalName(assignedRole), required)
                || "ROLE_EDUCATION_MANAGEMENT".equals(required) && EDUCATION_MANAGEMENT_ROLES.contains(assignedRole));
    }

    @Transient
    public boolean isEducationManagement() { return grants(getName(), "ROLE_EDUCATION_MANAGEMENT"); }

	@Transient
	private static final long serialVersionUID = 6318192070978248463L;
	// @Id
	// @GeneratedValue(strategy = GenerationType.IDENTITY)
	// private Long id;

	@Column(name = "role_name", length = 150, nullable = false)
	private String name;

	@Column(name = "role_description", length = 512, nullable = true)
	@Size(max = 512, message = "{validation.forms.role.description.size}")
	private String description;

	// --------------------------------------
	// GrantedAuthority implementation
	// --------------------------------------
	@Transient
	public String getAuthority() {
		return getName();
	}
	// --------------------------------------
	// GETTERS/SETTERS
	// --------------------------------------
	// public Long getId() {
	// return id;
	// }
	//
	// public void setId(Long id) {
	// this.id = id;
	// }

	public String getName() {
		return canonicalName(name);
	}

	public void setName(String name) {
		this.name = canonicalName(name);
	}

	public static String canonicalName(String name) {
		if ("ROLE_EDUCATION_MANAGERMENT".equals(name)) { return "ROLE_EDUCATION_MANAGEMENT"; }
		if ("ROLE_STUDENT_MANAGERMENT".equals(name)) { return "ROLE_STUDENT_MANAGEMENT"; }
		if ("ROLE_EXAM_MANAGERMENT".equals(name)) { return "ROLE_EXAM_MANAGEMENT"; }
		if ("ROLE_FINANCIAL_MANAGERMENT".equals(name)) { return "ROLE_FINANCIAL_MANAGEMENT"; }
		return name;
	}

	public String getDescription() {
		return description;
	}

	public void setDescription(String description) {
		this.description = description;
	}

	@Transient
	@Override
	public String toString() {
		return String.format("Role: %s, %s", this.name, this.description);
	}
}
