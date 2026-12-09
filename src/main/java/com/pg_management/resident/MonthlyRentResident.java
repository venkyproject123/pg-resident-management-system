package com.pg_management.resident;

import java.math.BigDecimal;
import java.time.LocalDate;

public record MonthlyRentResident(
		Long residentId,
		String name,
		String roomNumber,
		Integer sharing,
		String mobileNumber,
		BigDecimal rent,
		LocalDate joiningDate,
		boolean hasPhoto) {

	public MonthlyRentResident(
			Long residentId,
			String name,
			String roomNumber,
			Integer sharing,
			String mobileNumber,
			BigDecimal rent,
			LocalDate joiningDate) {
		this(residentId, name, roomNumber, sharing, mobileNumber, rent, joiningDate, false);
	}
}
