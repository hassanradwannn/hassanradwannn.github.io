---
title: "Hotel Reservation System"
summary: "A JavaFX desktop application for hotel reservations, with guest, receptionist and administrator workflows backed by MySQL."
category: "SOFTWARE / DESKTOP"
role: "Project contributor"
ownership: "Shared application"
status: "JavaFX desktop application"
technologies: ["Java", "JavaFX", "FXML", "Maven", "MySQL"]
order: 3
published: true
takeaway: "From room search to checkout."
links:
  - label: "View project on GitHub"
    url: "https://github.com/hassanradwannn/HotelReservationDesktop"
---

## One hotel, different responsibilities

I contributed to a shared object-oriented hotel reservation application. Guests search for rooms and make reservations; receptionists handle check-in, checkout and payments; administrators manage the hotel catalogue and staff.

## The reservation lifecycle

Availability checks account for dates, capacity, amenities and overlapping reservations. Pricing and reservation services handle the booking lifecycle, including cancellation and check-in/checkout operations.

## Application structure

JavaFX controllers and FXML views connect the interface to domain models and services. SQL repositories provide MySQL-backed persistence, keeping database operations separate from most interface code.
