function readBookingData() {
    // Prefer localStorage
    try {
        const cached = localStorage.getItem('hotelBookingData');
        if (cached) return JSON.parse(cached);
    } catch (e) {}
    // Fallback: URL param bd
    try {
        const params = new URLSearchParams(window.location.search);
        const bd = params.get('bd');
        if (bd) {
            const json = decodeURIComponent(escape(atob(bd)));
            return JSON.parse(json);
        }
    } catch (e) {}
    // Fallback: cookie
    try {
        const cookieMatch = document.cookie.match(/(?:^|; )booking_cache=([^;]*)/);
        if (cookieMatch && cookieMatch[1]) {
            return JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(cookieMatch[1])))));
        }
    } catch (e) {}
    return null;
}

function readCustomerData() {
    return {
        name: (localStorage.getItem('customerFullName') || '').trim(),
        email: (localStorage.getItem('customerEmail') || '').trim(),
        phone: (localStorage.getItem('phone') || '').trim(),
        address: (localStorage.getItem('address') || '').trim()
    };
}

function formatDateRange(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    const day = d.getDate().toString().padStart(2, '0');
    const month = d.toLocaleDateString('en-US', { month: 'long' });
    const year = d.getFullYear();
    const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
    return { day, monthYear: `${month}, ${year}`, weekday };
}

function renderInvoice() {
    const booking = readBookingData();
    if (!booking) return;

    const cust = readCustomerData();
    const now = new Date();
    document.getElementById('invNumber').textContent = `${now.getFullYear()}-${(now.getMonth()+1)}${now.getDate()}-${Math.floor(Math.random()*9000+1000)}`;
    document.getElementById('invDate').textContent = now.toLocaleString();

    // Bill to
    document.getElementById('billToName').textContent = cust.name || 'Guest Customer';
    document.getElementById('billToEmail').textContent = cust.email || '-';
    document.getElementById('billToPhone').textContent = cust.phone || '-';
    document.getElementById('billToAddress').textContent = cust.address || '-';

    // Reservation meta
    const params = new URLSearchParams(window.location.search);
    const reservationId = params.get('bookingId') || '-';
    document.getElementById('reservationId').textContent = reservationId;
    const ci = formatDateRange(booking.checkIn);
    const co = formatDateRange(booking.checkOut);
    document.getElementById('invCheckIn').textContent = `${ci.day} ${ci.monthYear} (${ci.weekday})`;
    document.getElementById('invCheckOut').textContent = `${co.day} ${co.monthYear} (${co.weekday})`;
    document.getElementById('invNights').textContent = booking.numberOfNights || '-';
    document.getElementById('invGuests').textContent = booking.totalGuests || ((booking.adults||0)+(booking.children||0)) || '-';

    // Items
    const tbody = document.getElementById('invoiceItems');
    tbody.innerHTML = '';
    let subtotal = 0;
    if (Array.isArray(booking.selectedRoomDetails) && booking.selectedRoomDetails.length > 0) {
        booking.selectedRoomDetails.forEach(room => {
            const tr = document.createElement('tr');
            const qty = room.quantity || 1;
            const rate = room.pricePerNight || (room.subtotalTotal && booking.numberOfNights ? (room.subtotalTotal/booking.numberOfNights/qty) : 0);
            const amount = room.subtotalTotal || (rate * qty * (booking.numberOfNights||1));
            subtotal += amount || 0;
            tr.innerHTML = `
                <td>${room.roomType} x ${booking.numberOfNights||1} Night(s)</td>
                <td class="text-center">${qty}</td>
                <td class="text-right">LKR ${Math.round(rate).toLocaleString()}</td>
                <td class="text-right">LKR ${Math.round(amount).toLocaleString()}</td>
            `;
            tbody.appendChild(tr);
        });
    } else {
        // Fallback single line
        const tr = document.createElement('tr');
        const amount = booking.totalAmount || 0;
        subtotal = amount;
        tr.innerHTML = `
            <td>${booking.totalRooms||1} Room(s) x ${booking.numberOfNights||1} Night(s)</td>
            <td class="text-center">${booking.totalRooms||1}</td>
            <td class="text-right">-</td>
            <td class="text-right">LKR ${Math.round(amount).toLocaleString()}</td>
        `;
        tbody.appendChild(tr);
    }

    const tax = 0; // Adjust if needed
    const total = booking.totalAmount || subtotal + tax;
    document.getElementById('subtotalAmt').textContent = `LKR ${Math.round(subtotal).toLocaleString()}`;
    document.getElementById('taxAmt').textContent = `LKR ${Math.round(tax).toLocaleString()}`;
    document.getElementById('totalAmt').textContent = `LKR ${Math.round(total).toLocaleString()}`;

    // Payment badge
    const unpaid = (new URLSearchParams(window.location.search).get('unpaid')) === '1';
    const badge = document.getElementById('paymentBadge');
    badge.textContent = unpaid ? 'UNPAID' : 'PAID';
    badge.className = `badge ${unpaid ? 'badge-warning' : 'badge-success'}`;
}

async function downloadInvoicePdf() {
    const section = document.getElementById('invoiceSection');
    if (!section) return;
    // Temporarily hide UI-only elements (like download button) from the PDF capture
    const toHide = Array.from(document.querySelectorAll('.no-print, #downloadPdfBtn'));
    const prevDisplays = toHide.map(el => el.style.display);
    toHide.forEach(el => { el.style.display = 'none'; });
    // Load libs dynamically if not present
    if (!window.html2canvas) {
        await new Promise(r => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
            s.onload = r; document.body.appendChild(s);
        });
    }
    if (!window.jspdf) {
        await new Promise(r => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
            s.onload = r; document.body.appendChild(s);
        });
    }
    const canvas = await html2canvas(section, { scale: 2, useCORS: true, backgroundColor: '#ffffff' });
    const imgData = canvas.toDataURL('image/png');
    const pdf = new window.jspdf.jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth - 20; // margins
    const imgHeight = canvas.height * imgWidth / canvas.width;
    let y = 10;
    pdf.addImage(imgData, 'PNG', 10, y, imgWidth, imgHeight);
    pdf.save('invoice.pdf');
    // Restore hidden elements after capture
    toHide.forEach((el, idx) => { el.style.display = prevDisplays[idx]; });
}

document.addEventListener('DOMContentLoaded', function() {
    renderInvoice();
    const btn = document.getElementById('downloadPdfBtn');
    if (btn) btn.addEventListener('click', downloadInvoicePdf);
});

// // Global variables
// let reservationData = null;
//
// // Sample hardcoded data for testing
// const sampleData = {
//     reservationId: "HTL-2024-001",
//     status: "confirmed",
//     checkInDate: "2024-12-15",
//     checkOutDate: "2024-12-18",
//     numberOfGuests: 2,
//     creditCardProvided: true,
//     customer: {
//         firstName: "John",
//         lastName: "Doe",
//         email: "john.doe@email.com",
//         phone: "+1-555-123-4567",
//         address: "123 Main Street, New York, NY 10001",
//         dateOfBirth: "1985-03-15",
//         nic: "198503151234",
//         passportId: null
//     }
// };
//
// // Get URL parameter
// function getUrlParameter(name) {
//     name = name.replace(/[\[]/, '\\[').replace(/[\]]/, '\\]');
//     const regex = new RegExp('[\\?&]' + name + '=([^&#]*)');
//     const results = regex.exec(location.search);
//     return results === null ? '' : decodeURIComponent(results[1].replace(/\+/g, ' '));
// }
//
// // Format date
// function formatDate(dateString) {
//     const date = new Date(dateString);
//     const options = {
//         year: 'numeric',
//         month: 'long',
//         day: 'numeric',
//         weekday: 'long'
//     };
//     return date.toLocaleDateString('en-US', options);
// }
//
// function getDateDay(dateString) {
//     const date = new Date(dateString);
//     return date.getDate().toString().padStart(2, '0');
// }
//
// function getDateMonth(dateString) {
//     const date = new Date(dateString);
//     const options = { month: 'long', year: 'numeric' };
//     return date.toLocaleDateString('en-US', options);
// }
//
// // Calculate nights between dates
// function calculateNights(checkIn, checkOut) {
//     const date1 = new Date(checkIn);
//     const date2 = new Date(checkOut);
//     const timeDiff = date2.getTime() - date1.getTime();
//     return Math.ceil(timeDiff / (1000 * 3600 * 24));
// }
//
// // Fetch reservation data - modified to use hardcoded data
// async function fetchReservationData(reservationId) {
//     // Simulate API delay
//     await new Promise(resolve => setTimeout(resolve, 1500));
//
//     // FOR HARDCODED DATA - return sample data
//     console.log('Using hardcoded sample data for reservation ID:', reservationId);
//     return sampleData;
//
//     // UNCOMMENT BELOW FOR REAL API CALL
//     /*
//     try {
//         const response = await fetch(`https://backendtestingportaljolanka.azurewebsites.net/api/Reservation?NIC=198112345X`);
//         if (!response.ok) {
//             throw new Error(`HTTP error! status: ${response.status}`);
//         }
//         const data = await response.json();
//         return data;
//     } catch (error) {
//         throw new Error(`Failed to fetch reservation: ${error.message}`);
//     }
//     */
// }
//
// // Populate data in HTML
// function populateReservationData(data) {
//     reservationData = data;
//
//     // Basic reservation info
//     document.getElementById('reservationId').textContent = data.reservationId;
//     document.getElementById('firstName').textContent = data.customer.firstName;
//     document.getElementById('lastName').textContent = data.customer.lastName;
//     document.getElementById('email').textContent = data.customer.email;
//     document.getElementById('phone').textContent = data.customer.phone;
//     document.getElementById('address').textContent = data.customer.address;
//     document.getElementById('dateOfBirth').textContent = formatDate(data.customer.dateOfBirth);
//
//     // NIC or Passport
//     const nicPassport = data.customer.nic || data.customer.passportId;
//     document.getElementById('nicPassport').textContent = nicPassport;
//
//     // Status with color coding
//     const statusElement = document.getElementById('status');
//     statusElement.textContent = data.status.toUpperCase();
//     statusElement.className = `font-weight-bold ${getStatusClass(data.status)}`;
//
//     // Check-in/out dates
//     document.getElementById('checkInDay').textContent = getDateDay(data.checkInDate);
//     document.getElementById('checkInDate').textContent = getDateMonth(data.checkInDate);
//     document.getElementById('checkOutDay').textContent = getDateDay(data.checkOutDate);
//     document.getElementById('checkOutDate').textContent = getDateMonth(data.checkOutDate);
//
//     // Guest count and nights
//     document.getElementById('guestCount').textContent = data.numberOfGuests;
//     const nights = calculateNights(data.checkInDate, data.checkOutDate);
//     document.getElementById('nightCount').textContent = nights;
//
//     // Payment information
//     document.getElementById('paymentMethod').textContent = data.creditCardProvided ? 'Credit Card' : 'Cash/Other';
//     const paymentStatus = (data.creditCardProvided && data.status !== 'cancelled') ? 'PAID' : 'PENDING';
//     const paymentStatusElement = document.getElementById('paymentStatus');
//     paymentStatusElement.textContent = paymentStatus;
//     paymentStatusElement.className = `font-weight-bold ${paymentStatus === 'PAID' ? 'text-success' : 'text-warning'}`;
//
//     // Show paid seal if conditions are met
//     if (data.creditCardProvided && data.status !== 'cancelled') {
//         document.getElementById('paidSeal').style.display = 'block';
//     }
//
//     // Calculate and show pricing (sample calculations)
//     const basePrice = 150;
//     const roomCost = basePrice * nights;
//     const serviceTax = Math.round(roomCost * 0.13);
//     const additionalServices = 50;
//     const total = roomCost + serviceTax + additionalServices;
//
//     document.getElementById('roomCost').textContent = `$${roomCost}`;
//     document.getElementById('serviceTax').textContent = `$${serviceTax}`;
//     document.getElementById('additionalServices').textContent = `$${additionalServices}`;
//     document.getElementById('totalAmount').textContent = `$${total}`;
// }
//
// function getStatusClass(status) {
//     switch (status.toLowerCase()) {
//         case 'confirmed': return 'text-success';
//         case 'pending': return 'text-warning';
//         case 'cancelled': return 'text-danger';
//         default: return 'text-info';
//     }
// }
//
// // Show error message
// function showError(message) {
//     document.getElementById('loadingSpinner').style.display = 'none';
//     document.getElementById('errorText').textContent = message;
//     document.getElementById('errorMessage').style.display = 'block';
// }
//
// // Hide loading and show content
// function showContent() {
//     document.getElementById('loadingSpinner').style.display = 'none';
//     document.getElementById('reservationContent').style.display = 'block';
// }
//
// // Download invoice as PDF
// async function downloadInvoice() {
//     if (!reservationData) {
//         alert('No reservation data available');
//         return;
//     }
//
//     try {
//         const { jsPDF } = window.jspdf;
//         const pdf = new jsPDF();
//
//         // Set font
//         pdf.setFont('helvetica');
//
//         // Header
//         pdf.setFontSize(20);
//         pdf.setTextColor(44, 62, 80);
//         pdf.text('GAUTAMA HOTEL', 105, 20, { align: 'center' });
//
//         pdf.setFontSize(12);
//         pdf.setTextColor(127, 140, 141);
//         pdf.text('Luxury Hotel & Resort', 105, 28, { align: 'center' });
//         pdf.text('Kathmandu, Nepal | Tel: 977-222-333-444', 105, 35, { align: 'center' });
//
//         // Invoice title
//         pdf.setFontSize(16);
//         pdf.setTextColor(0, 0, 0);
//         pdf.text('BOOKING INVOICE', 105, 50, { align: 'center' });
//
//         // Add paid seal if applicable
//         if (reservationData.creditCardProvided && reservationData.status !== 'cancelled') {
//             pdf.setFontSize(14);
//             pdf.setTextColor(39, 174, 96);
//             pdf.text('✓ PAID', 170, 50);
//         }
//
//         // Invoice details
//         pdf.setFontSize(10);
//         pdf.setTextColor(0, 0, 0);
//
//         let yPos = 70;
//
//         // Customer Information
//         pdf.setFontSize(12);
//         pdf.setFont('helvetica', 'bold');
//         pdf.text('CUSTOMER INFORMATION', 20, yPos);
//         yPos += 10;
//
//         pdf.setFont('helvetica', 'normal');
//         pdf.setFontSize(10);
//
//         const customerInfo = [
//             `Name: ${reservationData.customer.firstName} ${reservationData.customer.lastName}`,
//             `Email: ${reservationData.customer.email}`,
//             `Phone: ${reservationData.customer.phone}`,
//             `Address: ${reservationData.customer.address}`,
//             `ID: ${reservationData.customer.nic || reservationData.customer.passportId}`
//         ];
//
//         customerInfo.forEach(info => {
//             pdf.text(info, 20, yPos);
//             yPos += 6;
//         });
//
//         yPos += 10;
//
//         // Reservation Details
//         pdf.setFontSize(12);
//         pdf.setFont('helvetica', 'bold');
//         pdf.text('RESERVATION DETAILS', 20, yPos);
//         yPos += 10;
//
//         pdf.setFont('helvetica', 'normal');
//         pdf.setFontSize(10);
//
//         const checkInDate = new Date(reservationData.checkInDate).toLocaleDateString();
//         const checkOutDate = new Date(reservationData.checkOutDate).toLocaleDateString();
//         const nights = calculateNights(reservationData.checkInDate, reservationData.checkOutDate);
//
//         const reservationInfo = [
//             `Reservation ID: ${reservationData.reservationId}`,
//             `Check-in: ${checkInDate}`,
//             `Check-out: ${checkOutDate}`,
//             `Guests: ${reservationData.numberOfGuests}`,
//             `Nights: ${nights}`,
//             `Status: ${reservationData.status.toUpperCase()}`
//         ];
//
//         reservationInfo.forEach(info => {
//             pdf.text(info, 20, yPos);
//             yPos += 6;
//         });
//
//         yPos += 15;
//
//         // Cost Breakdown
//         pdf.setFontSize(12);
//         pdf.setFont('helvetica', 'bold');
//         pdf.text('COST BREAKDOWN', 20, yPos);
//         yPos += 10;
//
//         // Table header
//         pdf.setDrawColor(44, 62, 80);
//         pdf.setFillColor(248, 249, 250);
//         pdf.rect(20, yPos - 5, 170, 8, 'F');
//         pdf.rect(20, yPos - 5, 170, 8, 'S');
//
//         pdf.setFont('helvetica', 'bold');
//         pdf.setFontSize(10);
//         pdf.text('Description', 25, yPos);
//         pdf.text('Amount', 160, yPos);
//         yPos += 12;
//
//         // Cost items
//         pdf.setFont('helvetica', 'normal');
//         const basePrice = 150;
//         const roomCost = basePrice * nights;
//         const serviceTax = Math.round(roomCost * 0.13);
//         const additionalServices = 50;
//         const total = roomCost + serviceTax + additionalServices;
//
//         const costItems = [
//             { desc: `Room Cost (${nights} nights x $${basePrice})`, amount: `$${roomCost}` },
//             { desc: 'Service Tax (13%)', amount: `$${serviceTax}` },
//             { desc: 'Additional Services', amount: `$${additionalServices}` }
//         ];
//
//         costItems.forEach(item => {
//             pdf.text(item.desc, 25, yPos);
//             pdf.text(item.amount, 160, yPos);
//             yPos += 8;
//         });
//
//         // Total line
//         pdf.setDrawColor(44, 62, 80);
//         pdf.line(20, yPos, 190, yPos);
//         yPos += 8;
//
//         pdf.setFont('helvetica', 'bold');
//         pdf.setFontSize(12);
//         pdf.text('TOTAL AMOUNT', 25, yPos);
//         pdf.text(`$${total}`, 160, yPos);
//
//         yPos += 20;
//
//         // Payment Status
//         pdf.setFontSize(10);
//         pdf.setFont('helvetica', 'normal');
//         const paymentStatus = (reservationData.creditCardProvided && reservationData.status !== 'cancelled') ? 'PAID' : 'PENDING';
//         pdf.text(`Payment Status: ${paymentStatus}`, 20, yPos);
//         pdf.text(`Payment Method: ${reservationData.creditCardProvided ? 'Credit Card' : 'Cash/Other'}`, 20, yPos + 6);
//
//         // Footer
//         yPos = 260;
//         pdf.setFontSize(8);
//         pdf.setTextColor(127, 140, 141);
//         pdf.text('Thank you for choosing Gautama Hotel. We look forward to serving you!', 105, yPos, { align: 'center' });
//         pdf.text('For any queries, please contact us at info@gautama.com.np or 977-222-333-444', 105, yPos + 6, { align: 'center' });
//
//         // Generate filename
//         const filename = `Gautama_Invoice_${reservationData.reservationId}_${new Date().toISOString().split('T')[0]}.pdf`;
//
//         // Save the PDF
//         pdf.save(filename);
//
//     } catch (error) {
//         console.error('Error generating PDF:', error);
//         alert('Error generating invoice. Please try again.');
//     }
// }
//
// // Initialize page
// async function initializePage() {
//     try {
//         // Get reservation ID from URL parameter or use default
//         const reservationId = getUrlParameter('reservationId') || 'HTL-2024-001';
//
//         console.log('Initializing page with reservation ID:', reservationId);
//
//         // Fetch reservation data
//         const data = await fetchReservationData(reservationId);
//
//         // Validate the data
//         validateReservationData(data);
//
//         // Populate the page with data
//         populateReservationData(data);
//
//         // Show the content
//         showContent();
//
//         // Update URL with reservation ID
//         updateURL(reservationId);
//
//     } catch (error) {
//         console.error('Error initializing page:', error);
//         showError(error.message || 'Failed to load reservation details');
//     }
// }
//
// // Run when page loads
// document.addEventListener('DOMContentLoaded', initializePage);
//
// // Print functionality
// function printInvoice() {
//     window.print();
// }
//
// // Add print button functionality
// document.addEventListener('DOMContentLoaded', function() {
//     // Add print button next to download button
//     const downloadBtn = document.querySelector('.download-btn');
//     if (downloadBtn) {
//         const printBtn = document.createElement('button');
//         printBtn.className = 'btn btn-secondary no-print ml-2';
//         printBtn.innerHTML = '<i class="fa fa-print"></i> Print Invoice';
//         printBtn.onclick = printInvoice;
//         downloadBtn.parentNode.insertBefore(printBtn, downloadBtn.nextSibling);
//     }
// });
//
// // Handle browser back button
// window.addEventListener('popstate', function(event) {
//     // Reload page if user navigates back
//     location.reload();
// });
//
// // Update URL when reservation is loaded
// function updateURL(reservationId) {
//     const newUrl = `${window.location.pathname}?reservationId=${reservationId}`;
//     window.history.replaceState({ reservationId }, '', newUrl);
// }
//
// // Format currency
// function formatCurrency(amount) {
//     return new Intl.NumberFormat('en-US', {
//         style: 'currency',
//         currency: 'USD'
//     }).format(amount);
// }
//
// // Validate reservation data
// function validateReservationData(data) {
//     const required = ['reservationId', 'checkInDate', 'checkOutDate', 'customer'];
//     const customerRequired = ['firstName', 'lastName', 'email'];
//
//     for (let field of required) {
//         if (!data[field]) {
//             throw new Error(`Missing required field: ${field}`);
//         }
//     }
//
//     for (let field of customerRequired) {
//         if (!data.customer[field]) {
//             throw new Error(`Missing required customer field: ${field}`);
//         }
//     }
//
//     // Validate dates
//     const checkIn = new Date(data.checkInDate);
//     const checkOut = new Date(data.checkOutDate);
//
//     if (checkOut <= checkIn) {
//         throw new Error('Check-out date must be after check-in date');
//     }
//
//     return true;
// }
//
// // Auto-refresh functionality (optional)
// function setupAutoRefresh() {
//     // Refresh every 5 minutes to check for status updates
//     setInterval(async () => {
//         if (reservationData && reservationData.status === 'pending') {
//             try {
//                 const updatedData = await fetchReservationData(reservationData.reservationId);
//                 if (updatedData.status !== reservationData.status) {
//                     populateReservationData(updatedData);
//                     // Show notification of status change
//                     showStatusUpdateNotification(updatedData.status);
//                 }
//             } catch (error) {
//                 console.error('Auto-refresh failed:', error);
//             }
//         }
//     }, 300000); // 5 minutes
// }
//
// // Show status update notification
// function showStatusUpdateNotification(newStatus) {
//     const notification = document.createElement('div');
//     notification.className = 'alert alert-info alert-dismissible fade show';
//     notification.innerHTML = `
//         <strong>Status Updated!</strong> Your reservation status has been changed to: ${newStatus.toUpperCase()}
//         <button type="button" class="close" data-dismiss="alert">
//             <span>&times;</span>
//         </button>
//     `;
//
//     const container = document.querySelector('.container');
//     container.insertBefore(notification, container.firstChild);
//
//     // Auto-dismiss after 5 seconds
//     setTimeout(() => {
//         notification.remove();
//     }, 5000);
// }
//
// // Enable auto-refresh for pending reservations (uncomment to enable)
// // setupAutoRefresh();

// Setup account header functionality
function setupAccountHeader() {
    const customerId = localStorage.getItem('customerId');
    const isAuthenticated = localStorage.getItem('isAuthenticated');
    const userName = localStorage.getItem('userName');
    
    const accountDropdown = document.getElementById('accountDropdown');
    const signInButton = document.getElementById('signInButton');
    const signUpButton = document.getElementById('signUpButton');
    
    if (customerId && isAuthenticated === 'true') {
        // User is authenticated - show account dropdown
        if (accountDropdown) {
            accountDropdown.style.display = 'block';
            
            // Set customer name in dropdown
            const customerNameDisplay = document.getElementById('customerNameDisplay');
            const customerEmailDisplay = document.getElementById('customerEmailDisplay');
            
            const customerFullName = localStorage.getItem('customerFullName');
            const customerEmail = localStorage.getItem('customerEmail');
            
            if (customerNameDisplay) {
                customerNameDisplay.textContent = customerFullName || userName || 'Account';
            }
            
            if (customerEmailDisplay) {
                customerEmailDisplay.textContent = customerEmail || userName || 'user@example.com';
            }
        }
        
        // Hide sign in/sign up buttons
        if (signInButton) signInButton.style.display = 'none';
        if (signUpButton) signUpButton.style.display = 'none';
        
    } else {
        // User is not authenticated - show sign in/sign up buttons
        if (accountDropdown) {
            accountDropdown.style.display = 'none';
        }
        
        if (signInButton) signInButton.style.display = 'block';
        if (signUpButton) signUpButton.style.display = 'block';
    }
}

// Show account information modal/alert
function showAccountInfo() {
    const customerId = localStorage.getItem('customerId');
    const userName = localStorage.getItem('userName');
    const authTimestamp = localStorage.getItem('authTimestamp');
    
    if (authTimestamp) {
        const loginDate = new Date(parseInt(authTimestamp)).toLocaleString();
        alert(`Account Information:\n\nCustomer ID: ${customerId}\nUsername: ${userName}\nLast Login: ${loginDate}`);
    } else {
        alert(`Account Information:\n\nCustomer ID: ${customerId}\nUsername: ${userName}`);
    }
}

// Logout function
function logout() {
    if (confirm('Are you sure you want to sign out?')) {
        // Clear all authentication and booking data
        localStorage.removeItem('customerId');
        localStorage.removeItem('userName');
        localStorage.removeItem('isAuthenticated');
        localStorage.removeItem('authTimestamp');
        
        // Clear booking data
        const bookingKeys = [
            'hotelBookingData',
            'hotelBookingTimestamp',
            'selectedRoomDetails',
            'bookingSummary',
            'hotel_booking_cache',
            'redirect_after_login'
        ];

        bookingKeys.forEach(key => {
            localStorage.removeItem(key);
        });
        
        // Use DataCacheManager if available
        if (window.dataCacheManager) {
            window.dataCacheManager.forceCleanupAllData();
        }
        
        // Redirect to home page
        window.location.href = 'index.html';
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', function() {
    setupAccountHeader();

    try {
        const params = new URLSearchParams(window.location.search);
        const isUnpaid = params.get('unpaid') === '1';
        if (isUnpaid) {
            const messageDiv = document.createElement('div');
            messageDiv.className = 'booking-message';
            messageDiv.style.cssText = `
                background-color: #fff3cd;
                color: #856404;
                padding: 20px;
                border: 1px solid #ffeaa7;
                border-radius: 8px;
                margin-bottom: 20px;
                text-align: center;
                box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            `;
            messageDiv.innerHTML = `
                <h3 style="margin: 0 0 10px 0; font-size: 18px;">Booking Pending Payment</h3>
                <p style="margin: 0 0 12px 0; font-size: 16px;">Please complete your payment before <strong>7:00 PM today</strong> to secure your reservation. Otherwise, it may be cancelled automatically.</p>
                <button id="dismissUnpaidBanner" class="btn btn-warning" style="padding: 6px 16px; font-size: 14px;">OK</button>
            `;
            const container = document.querySelector('.container');
            if (container) {
                container.insertBefore(messageDiv, container.firstChild);
            }
            const okBtn = document.getElementById('dismissUnpaidBanner');
            if (okBtn) {
                okBtn.addEventListener('click', function() {
                    if (messageDiv && messageDiv.parentNode) {
                        messageDiv.parentNode.removeChild(messageDiv);
                    }
                });
            }
        }
    } catch (e) {
        console.warn('Unable to render unpaid banner:', e);
    }
});