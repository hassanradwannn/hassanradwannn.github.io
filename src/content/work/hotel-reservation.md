---
title: "Hotel Reservation System"
summary: "A JavaFX desktop application for hotel reservations, with guest, receptionist and administrator workflows backed by MySQL."
category: "SOFTWARE / DESKTOP"
role: "Project contributor"
ownership: "Shared application"
status: "JavaFX desktop application"
technologies: ["Java", "JavaFX", "FXML", "Maven", "MySQL"]
order: 4
published: true
takeaway: "From room search to checkout."
links:
  - label: "View project on GitHub"
    url: "https://github.com/hassanradwannn/HotelReservationDesktop"
screenshots:
  - id: "guest-home"
    title: "Guest home"
    label: "APPLICATION SCREEN"
    description: "Search by dates, guest count, budget, room type and amenities, with reservations and guest services close at hand."
    caption: "Guest home — room search and guest services."
    alt: "Hotel guest home with a burgundy and cream interface, room-search controls and guest-service panels."
    original: "/images/hotel/01-guest-home.png"
    width: 976
    height: 535
  - id: "room-search"
    title: "01 / Find the right room"
    label: "APPLICATION SCREEN"
    description: "Search results bring nightly rates, total stay cost, available rooms and matching amenities together before booking."
    caption: "Room search — availability, pricing and amenities."
    alt: "Hotel search results showing The Lobby Deluxe, nightly pricing, amenities and a Reserve button."
    original: "/images/hotel/02-room-search-results.png"
    width: 1028
    height: 282
  - id: "booking-summary"
    title: "02 / Review the stay"
    label: "APPLICATION SCREEN"
    description: "The booking form pairs room and date choices with a live cost summary, including amenities and the deposit due."
    caption: "Booking — stay summary, total cost and deposit."
    alt: "Make a Reservation screen with date controls, an optional gym pass and a detailed burgundy cost-summary panel."
    original: "/images/hotel/03-reservation-cost-summary.png"
    width: 644
    height: 454
  - id: "reservation-details"
    title: "03 / Manage a reservation"
    label: "APPLICATION SCREEN"
    description: "Guests can review reservation status and invoice totals, select a payment method, pay a deposit or cancel the booking."
    caption: "Reservation details — status, invoice and deposit payment."
    alt: "Reservation details with a pending booking, payment selection and an invoice summary."
    original: "/images/hotel/04-reservation-details.png"
    width: 612
    height: 424
  - id: "admin-inventory"
    title: "04 / Manage the hotel"
    label: "APPLICATION SCREEN"
    description: "The administrator’s inventory lists room numbers, types, amenities and views, with controls for adding and removing rooms."
    caption: "Admin dashboard — room inventory and management."
    alt: "Administrator dashboard with a room inventory table and navigation for guests, reservations, room types and amenities."
    original: "/images/hotel/05-admin-room-inventory.png"
    width: 978
    height: 500
---

## One hotel, different responsibilities

I contributed to a shared object-oriented hotel reservation application. Guests search for rooms and make reservations; receptionists handle check-in, checkout and payments; administrators manage the hotel catalogue and staff.

## The reservation lifecycle

A booking starts as pending, with a 25% deposit due. The system’s date controls trigger reservation rules, including cancelling unpaid bookings and moving stays into check-in and checkout queues.

Availability, pricing and reservation services keep those rules separate from the interface. Guests can review the cost before booking and return to the same reservation to manage its payment and status.

## Application structure

JavaFX controllers and FXML views connect the interface to domain models and services. SQL repositories provide MySQL-backed persistence, keeping database operations separate from most interface code.
