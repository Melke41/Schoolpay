package com.schoolpay.service;

import com.schoolpay.dto.CreateStudentRequest;
import com.schoolpay.dto.StudentResponse;
import com.schoolpay.dto.UpdateStudentRequest;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StudentService {

    private final SchoolRepository schoolRepository;
    private final StudentRepository studentRepository;

    public StudentResponse createStudent(CreateStudentRequest request, Long schoolId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        Student student = Student.builder()
                .school(school)
                .fullName(request.getFullName())
                .grade(request.getGrade())
                .parentName(request.getParentName())
                .parentPhone(request.getParentPhone())
                .hasBus(request.getHasBus() != null ? request.getHasBus() : false)
                .isActive(true)
                .build();

        Student saved = studentRepository.save(student);
        return mapToResponse(saved);
    }

    public List<StudentResponse> getStudentsBySchool(Long schoolId) {
        return studentRepository.findBySchoolId(schoolId)
                .stream()
                .sorted((s1, s2) -> s1.getFullName().compareToIgnoreCase(s2.getFullName()))
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public List<StudentResponse> getActiveStudentsBySchool(Long schoolId) {
        return studentRepository.findBySchoolIdAndIsActiveTrue(schoolId)
                .stream()
                .sorted((s1, s2) -> s1.getFullName().compareToIgnoreCase(s2.getFullName()))
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public StudentResponse getStudentById(Long studentId, Long schoolId) {
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        verifyTenant(student, schoolId);
        return mapToResponse(student);
    }

    public StudentResponse updateStudent(Long studentId, UpdateStudentRequest request, Long schoolId) {
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        verifyTenant(student, schoolId);

        if (request.getFullName() != null) {
            student.setFullName(request.getFullName());
        }
        if (request.getGrade() != null) {
            student.setGrade(request.getGrade());
        }
        if (request.getParentName() != null) {
            student.setParentName(request.getParentName());
        }
        if (request.getParentPhone() != null) {
            student.setParentPhone(request.getParentPhone());
        }
        if (request.getHasBus() != null) {
            student.setHasBus(request.getHasBus());
        }

        Student saved = studentRepository.save(student);
        return mapToResponse(saved);
    }

    public StudentResponse deactivateStudent(Long studentId, Long schoolId) {
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        verifyTenant(student, schoolId);
        student.setIsActive(false);
        Student saved = studentRepository.save(student);
        return mapToResponse(saved);
    }

    public StudentResponse reactivateStudent(Long studentId, Long schoolId) {
        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        verifyTenant(student, schoolId);
        student.setIsActive(true);
        Student saved = studentRepository.save(student);
        return mapToResponse(saved);
    }

    private void verifyTenant(Student student, Long schoolId) {
        Long studentSchoolId = student.getSchool() != null ? student.getSchool().getId() : null;
        if (studentSchoolId == null || !studentSchoolId.equals(schoolId)) {
            throw new TenantAccessException("Access denied for this student");
        }
    }

    private StudentResponse mapToResponse(Student student) {
        return StudentResponse.builder()
                .id(student.getId())
                .schoolId(student.getSchool() != null ? student.getSchool().getId() : null)
                .schoolName(student.getSchool() != null ? student.getSchool().getName() : null)
                .fullName(student.getFullName())
                .grade(student.getGrade())
                .parentName(student.getParentName())
                .parentPhone(student.getParentPhone())
                .hasBus(student.getHasBus())
                .isActive(student.getIsActive())
                .createdAt(student.getCreatedAt())
                .build();
    }
}
