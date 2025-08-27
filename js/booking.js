
let countriesData = [];

// Function to parse URL parameters
function getUrlParams() {
    const urlParams = new URLSearchParams(window.location.search);
    return {
        checkIn: urlParams.get('checkIn'),
        checkOut: urlParams.get('checkOut'),
        adults: parseInt(urlParams.get('adults')) || 0,
        children: parseInt(urlParams.get('children')) || 0,
        roomIds: urlParams.get('roomIds')?.split(',') || [],
        roomQuantities: urlParams.get('roomQuantities') ? JSON.parse(urlParams.get('roomQuantities')) : {},
        totalAmount: parseFloat(urlParams.get('totalAmount')) || 0,
        bd: urlParams.get('bd')
    };
}

// Function to format date
function formatDate(dateString) {
    const date = new Date(dateString);
    const day = date.getDate().toString().padStart(2, '0');
    const month = date.toLocaleDateString('en-US', { month: 'long' });
    const year = date.getFullYear();
    const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
    return {
        day: day,
        monthYear: `${month}, ${year}`,
        weekday: weekday
    };
}

// Function to calculate nights between dates
function calculateNights(checkIn, checkOut) {
    const startDate = new Date(checkIn);
    const endDate = new Date(checkOut);
    const timeDiff = endDate.getTime() - startDate.getTime();
    return Math.ceil(timeDiff / (1000 * 3600 * 24));
}

// Function to load cached room data from room selection
function loadCachedRoomData() {
    try {
        // Get cached room data from multiple sources
        const hotelBookingData = localStorage.getItem('hotelBookingData');
        const selectedRoomDetails = localStorage.getItem('selectedRoomDetails');
        
        if (hotelBookingData) {
            const bookingData = JSON.parse(hotelBookingData);
            console.log('Found cached hotel booking data:', bookingData);
            
            // Update the reservation display with cached data
            updateReservationFromCache(bookingData);
            return true;
        }
        
        // If full booking data isn't found, try to reconstruct from room details + URL or availability cache
        if (selectedRoomDetails) {
            const roomDetails = JSON.parse(selectedRoomDetails);
            console.log('Found cached room details (no full booking data). Attempting reconstruction.');

            // Prefer URL params for dates/guests/amount
            const params = getUrlParams();

            // Fallback to DataCacheManager availability cache if URL missing
            let checkIn = params.checkIn;
            let checkOut = params.checkOut;
            let adults = params.adults;
            let children = params.children;
            let totalAmount = params.totalAmount;
            let numberOfNights = params.checkIn && params.checkOut ? calculateNights(params.checkIn, params.checkOut) : null;

            if ((!checkIn || !checkOut) && window.dataCacheManager) {
                try {
                    const availability = window.dataCacheManager.getCache('availability');
                    if (availability) {
                        checkIn = checkIn || availability.checkIn;
                        checkOut = checkOut || availability.checkOut;
                        adults = adults || parseInt(availability.adults || '0', 10);
                        children = children || parseInt(availability.children || '0', 10);
                        numberOfNights = numberOfNights || (availability.checkIn && availability.checkOut ? calculateNights(availability.checkIn, availability.checkOut) : null);
                    }
                } catch (e) {
                    // no-op
                }
            }

            // Compute totals if missing
            const computedTotal = roomDetails.reduce((sum, r) => sum + (r.subtotalTotal || 0), 0);
            totalAmount = totalAmount || computedTotal || 0;
            const totalGuests = (adults || 0) + (children || 0);

            const reconstructed = {
                checkIn: checkIn || null,
                checkOut: checkOut || null,
                numberOfNights: numberOfNights || null,
                adults: adults || 0,
                children: children || 0,
                totalGuests: totalGuests,
                selectedRoomDetails: roomDetails,
                totalRooms: roomDetails.reduce((sum, r) => sum + (parseInt(r.quantity || 0, 10) || 0), 0),
                totalAmount: totalAmount
            };

            updateReservationFromCache(reconstructed);
            return true;
        }
        
        // Check DataCacheManager if available
        if (window.dataCacheManager) {
            const cachedData = window.dataCacheManager.getCache('roomSelection');
            if (cachedData) {
                console.log('Found cached data from DataCacheManager:', cachedData);
                // Try reconstructing minimal reservation data from availability cache
                try {
                    const availability = window.dataCacheManager.getCache('availability');
                    if (availability) {
                        const reconstructed = {
                            checkIn: availability.checkIn || null,
                            checkOut: availability.checkOut || null,
                            numberOfNights: (availability.checkIn && availability.checkOut) ? calculateNights(availability.checkIn, availability.checkOut) : null,
                            adults: parseInt(availability.adults || '0', 10),
                            children: parseInt(availability.children || '0', 10),
                            totalGuests: (parseInt(availability.adults || '0', 10) + parseInt(availability.children || '0', 10)),
                            selectedRoomDetails: [],
                            totalRooms: 0,
                            totalAmount: 0
                        };
                        updateReservationFromCache(reconstructed);
                        return true;
                    }
                } catch (e) {
                    // no-op
                }
            }
        }
        
        return false;
    } catch (error) {
        console.error('Error loading cached room data:', error);
        return false;
    }
}

// Function to update reservation display from cached data
function updateReservationFromCache(bookingData) {
    if (!bookingData) return;
    
    // Update check-in date
    if (bookingData.checkIn) {
        const checkInFormatted = formatDate(bookingData.checkIn);
        document.getElementById('checkin-day').textContent = checkInFormatted.day;
        document.getElementById('checkin-date').innerHTML = `${checkInFormatted.monthYear}<br>${checkInFormatted.weekday}`;
    }

    // Update check-out date
    if (bookingData.checkOut) {
        const checkOutFormatted = formatDate(bookingData.checkOut);
        document.getElementById('checkout-day').textContent = checkOutFormatted.day;
        document.getElementById('checkout-date').innerHTML = `${checkOutFormatted.monthYear}<br>${checkOutFormatted.weekday}`;
    }

    // Update nights
    if (bookingData.numberOfNights) {
        document.getElementById('total-nights').textContent = bookingData.numberOfNights;
    }

    // Update total guests
    if (bookingData.totalGuests) {
        document.getElementById('total-guests').textContent = bookingData.totalGuests;
    }

    // Update reservation table with room details
    const tbody = document.getElementById('reservation-details');
    tbody.innerHTML = '';

    if (bookingData.selectedRoomDetails && bookingData.selectedRoomDetails.length > 0) {
        bookingData.selectedRoomDetails.forEach(room => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${room.quantity} ${room.roomType} x ${bookingData.numberOfNights} Night${bookingData.numberOfNights > 1 ? 's' : ''}</td>
                <td>LKR ${room.subtotalTotal.toLocaleString()}</td>
            `;
            tbody.appendChild(row);
        });
    } else if (bookingData.totalRooms && bookingData.numberOfNights) {
        // Fallback display
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${bookingData.totalRooms} Room${bookingData.totalRooms > 1 ? 's' : ''} x ${bookingData.numberOfNights} Night${bookingData.numberOfNights > 1 ? 's' : ''}</td>
            <td>LKR ${bookingData.totalAmount.toLocaleString()}</td>
        `;
        tbody.appendChild(row);
    }

    // Update total amount
    if (bookingData.totalAmount) {
        document.getElementById('total-amount').textContent = `LKR ${bookingData.totalAmount.toLocaleString()}`;
    }
}

// Function to update reservation display
function updateReservation() {
    // First try to load from cached data
    let hasCachedData = loadCachedRoomData();
    
    // If no cached data, try URL-embedded base64 minimal payload
    if (!hasCachedData) {
        try {
            const params = getUrlParams();
            if (params.bd) {
                const json = decodeURIComponent(escape(atob(params.bd)));
                const embedded = JSON.parse(json);
                // Render immediately
                updateReservationFromCache(embedded);
                // Persist to localStorage for subsequent steps
                try {
                    localStorage.setItem('hotelBookingData', JSON.stringify(embedded));
                    localStorage.setItem('selectedRoomDetails', JSON.stringify(embedded.selectedRoomDetails || []));
                    localStorage.setItem('hotelBookingTimestamp', Date.now().toString());
                } catch (e) {}
                hasCachedData = true;
            }
        } catch (e) {
            console.warn('Failed to parse embedded booking data (bd):', e);
        }
    }

    // If still no data, try cookie fallback
    if (!hasCachedData) {
        try {
            const cookieMatch = document.cookie.match(/(?:^|; )booking_cache=([^;]*)/);
            if (cookieMatch && cookieMatch[1]) {
                const decoded = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(cookieMatch[1])))));
                updateReservationFromCache(decoded);
                try {
                    localStorage.setItem('hotelBookingData', JSON.stringify(decoded));
                    localStorage.setItem('selectedRoomDetails', JSON.stringify(decoded.selectedRoomDetails || []));
                    localStorage.setItem('hotelBookingTimestamp', Date.now().toString());
                } catch (e) {}
                hasCachedData = true;
            }
        } catch (e) {
            console.warn('Failed to read booking_cache cookie:', e);
        }
    }
    
    if (!hasCachedData) {
        // Fallback to URL parameters
        const params = getUrlParams();
        updateReservationFromParams(params);
    }
}

// Function to update reservation from URL parameters (fallback)
function updateReservationFromParams(params) {
    if (params.checkIn && params.checkOut) {
        // Update check-in date
        const checkInFormatted = formatDate(params.checkIn);
        document.getElementById('checkin-day').textContent = checkInFormatted.day;
        document.getElementById('checkin-date').innerHTML = `${checkInFormatted.monthYear}<br>${checkInFormatted.weekday}`;

        // Update check-out date
        const checkOutFormatted = formatDate(params.checkOut);
        document.getElementById('checkout-day').textContent = checkOutFormatted.day;
        document.getElementById('checkout-date').innerHTML = `${checkOutFormatted.monthYear}<br>${checkOutFormatted.weekday}`;

        // Calculate and update nights
        const nights = calculateNights(params.checkIn, params.checkOut);
        document.getElementById('total-nights').textContent = nights;

        // Update total guests
        const totalGuests = params.adults + params.children;
        document.getElementById('total-guests').textContent = totalGuests;

        // Update reservation table
        const tbody = document.getElementById('reservation-details');
        tbody.innerHTML = '';

        // Calculate total rooms
        const totalRooms = Object.values(params.roomQuantities).reduce((sum, qty) => sum + qty, 0) || params.roomIds.length;

        // Add room details
        if (totalRooms > 0 && params.totalAmount > 0) {
            tbody.innerHTML = `
                <tr>
                    <td>${totalRooms} Room${totalRooms > 1 ? 's' : ''} x ${nights} Night${nights > 1 ? 's' : ''}</td>
                    <td>LKR ${params.totalAmount.toLocaleString()}</td>
                </tr>
            `;
        }

        // Update total amount
        if (params.totalAmount > 0) {
            document.getElementById('total-amount').textContent = `LKR ${params.totalAmount.toLocaleString()}`;
        }
    }
}

// Global variable to store customer ID
let savedCustomerId = null;

// Function to fetch customer data by ID and prefill the form
async function loadCustomerData() {
    try {
        // Check if user is authenticated
        let customerId = localStorage.getItem('customerId');
        const isAuthenticated = localStorage.getItem('isAuthenticated');
        
        if (!customerId || !isAuthenticated) {
            console.log('No authenticated customer found');
            return false;
        }

        console.log('Loading customer data for ID:', customerId);
        
        // Show loading state
        showLoadingMessage('Loading your information...');

        // Fetch customer data from API
        const response = await fetch(`https://backendtestingportaljolanka.azurewebsites.net/api/Customer/${customerId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            }
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const customerData = await response.json();
        console.log('Customer data fetched:', customerData);

        // Store customer ID globally
        savedCustomerId = customerId;

        // Store customer name for header display
        if (customerData.firstName && customerData.lName) {
            const fullName = `${customerData.firstName} ${customerData.lName}`;
            localStorage.setItem('customerFullName', fullName);
        }
        if (customerData.emailAddress) {
            localStorage.setItem('customerEmail', customerData.emailAddress);
        }

        // Prefill form with customer data
        await prefillCustomerForm(customerData);
        
        // Update header with actual customer data
        updateAccountHeader(customerData);
        
        // Hide loading message
        hideLoadingMessage();
        
        // Show success message
        showInfoMessage('Your personal information has been loaded from your account. You can edit it if needed and proceed to payment.');

        return true;

    } catch (error) {
        console.error('Error loading customer data:', error);
        hideLoadingMessage();
        
        // Show error but don't block the user - they can still fill the form manually
        showInfoMessage('Unable to load your saved information. Please fill in your details manually.', 'warning');
        
        return false;
    }
}

// Function to prefill the customer form with fetched data
async function prefillCustomerForm(customerData) {
    try {
        // Map customer data to form fields
        const fieldMappings = {
            'firstName': customerData.firstName,
            'lastName': customerData.lName || customerData.lastName,
            'email': customerData.emailAddress || customerData.email,
            'phone': customerData.phone,
            'address': customerData.address,
            'passportId': customerData.passportId,
            'nic': customerData.nic,
            'dob': customerData.dob ? customerData.dob.split('T')[0] : '', // Format date for input
            'gender': customerData.gender
        };

        // Fill form fields
        Object.entries(fieldMappings).forEach(([fieldId, value]) => {
            const field = document.getElementById(fieldId);
            if (field && value) {
                field.value = value;
                
                // Trigger change event for validation
                field.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });

        // Handle country field - now directly available as countryName
        if (customerData.countryName) {
            const countryField = document.getElementById('country');
            if (countryField) {
                countryField.value = customerData.countryName;
                countryField.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }

        console.log('Customer form prefilled successfully');

    } catch (error) {
        console.error('Error prefilling customer form:', error);
    }
}

// Country field is now set directly from API response (countryName field)

// Function to show loading message
function showLoadingMessage(message) {
    // Remove existing messages
    const existingMessages = document.querySelectorAll('.booking-message, .booking-error, .loading-message');
    existingMessages.forEach(msg => msg.remove());

    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'loading-message';
    loadingDiv.style.cssText = `
        background-color: #e1f5fe;
        color: #01579b;
        padding: 15px;
        border: 1px solid #b3e5fc;
        border-radius: 5px;
        margin-bottom: 20px;
        text-align: center;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
    `;

    loadingDiv.innerHTML = `
        <div style="border: 2px solid #f3f3f3; border-top: 2px solid #01579b; border-radius: 50%; width: 20px; height: 20px; animation: spin 1s linear infinite;"></div>
        <span>${message}</span>
        <style>
            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
        </style>
    `;

    // Insert at the top of the personal info section
    const personalInfoSection = document.querySelector('.personal-info');
    if (personalInfoSection) {
        personalInfoSection.insertBefore(loadingDiv, personalInfoSection.firstChild);
    }
}

// Function to hide loading message
function hideLoadingMessage() {
    const loadingMessages = document.querySelectorAll('.loading-message');
    loadingMessages.forEach(msg => msg.remove());
}

// Function to show info message
function showInfoMessage(message, type = 'info') {
    // Remove existing messages
    const existingMessages = document.querySelectorAll('.booking-message, .booking-error, .loading-message');
    existingMessages.forEach(msg => msg.remove());

    const messageDiv = document.createElement('div');
    messageDiv.className = 'booking-message';
    
    const colors = {
        info: { bg: '#d1ecf1', border: '#bee5eb', text: '#0c5460' },
        success: { bg: '#d4edda', border: '#c3e6cb', text: '#155724' },
        warning: { bg: '#fff3cd', border: '#ffeaa7', text: '#856404' }
    };
    
    const colorScheme = colors[type] || colors.info;
    
    messageDiv.style.cssText = `
        background-color: ${colorScheme.bg};
        color: ${colorScheme.text};
        padding: 15px;
        border: 1px solid ${colorScheme.border};
        border-radius: 5px;
        margin-bottom: 20px;
        text-align: center;
    `;

    messageDiv.textContent = message;

    // Insert at the top of the personal info section
    const personalInfoSection = document.querySelector('.personal-info');
    if (personalInfoSection) {
        personalInfoSection.insertBefore(messageDiv, personalInfoSection.firstChild);
    }

    // Auto-remove after 5 seconds
    setTimeout(() => {
        if (messageDiv.parentNode) {
            messageDiv.remove();
        }
    }, 5000);
}

function getPersonalInfo() {
    const countryInput = document.getElementById('country');
    const selectedCountryName = countryInput.value.trim();

    // Find the country object to get the countryId (still needed for API calls that require ID)
    const selectedCountry = window.countriesData ? window.countriesData.find(country => country.countryName === selectedCountryName) : null;
    const countryOfResidence_id = selectedCountry ? selectedCountry.countryId : null;

    return {
        firstName: document.getElementById('firstName').value.trim(),
        lName: document.getElementById('lastName').value.trim(),
        emailAddress: document.getElementById('email').value.trim(),
        phone: document.getElementById('phone').value.trim(),
        address: document.getElementById('address').value.trim(),
        passportId: document.getElementById('passportId').value.trim(),
        nic: document.getElementById('nic').value.trim(),
        countryOfResidence_id: countryOfResidence_id, // Country ID for API calls
        countryName: selectedCountryName, // Country name for display
        dob: document.getElementById('dob').value || null,
        gender: document.getElementById('gender').value,
    };
}

// Function to collect payment information
function getPaymentInfo() {
    const form = document.querySelector('.card-info form');
    const inputs = form.querySelectorAll('input[type="text"]');
    const radios = form.querySelectorAll('input[type="radio"]:checked');
    const paymentInfo = {};

    inputs.forEach(input => {
        const placeholder = input.getAttribute('placeholder');
        if (placeholder && input.value.trim()) {
            const fieldName = placeholder.toLowerCase().replace(/\s+/g, '_');
            paymentInfo[fieldName] = input.value.trim();
        }
    });

    // Get selected payment method
    if (radios.length > 0) {
        paymentInfo.payment_method = radios[0].parentElement.textContent.trim();
    }

    return paymentInfo;
}


// Updated function to validate customer details
function validateCustomerDetails(personalInfo) {
    const errors = [];

    if (!personalInfo.firstName) {
        errors.push('First name is required');
    }
    if (!personalInfo.lName) {
        errors.push('Last name is required');
    }
    if (!personalInfo.emailAddress) {
        errors.push('Email is required');
    }
    if (!personalInfo.phone) {
        errors.push('Phone number is required');
    }
    if (!personalInfo.nic) {
        errors.push('NIC is required');
    }
    if (!personalInfo.countryName && !personalInfo.countryOfResidence_id) {
        errors.push('Country is required');
    }
    if (!personalInfo.gender) {
        errors.push('Gender is required');
    }

    return errors;
}
// Function to validate user details (personal information) - keeping for backward compatibility
function validateUserDetails(personalInfo) {
    return validateCustomerDetails(personalInfo);
}

// Function to check if payment details are provided
function hasPaymentDetails(paymentInfo) {
    return !!(paymentInfo.card_number &&
        paymentInfo.card_holder_name &&
        paymentInfo.cvc);
}

// Function to validate payment details
function validatePaymentDetails(paymentInfo) {
    const errors = [];

    if (!paymentInfo.card_number) {
        errors.push('Card number is required');
    }
    if (!paymentInfo.card_holder_name) {
        errors.push('Card holder name is required');
    }
    if (!paymentInfo.cvc) {
        errors.push('CVC is required');
    }

    // Validate terms and conditions (must use the specific Terms checkbox)
    const termsCheckbox = document.getElementById('termsCheckbox');
    if (!termsCheckbox || !termsCheckbox.checked) {
        errors.push('You must agree to the terms and conditions');
    }

    return errors;
}

// Customer loading functions removed - not needed since user is already authenticated

// Function to show loading state
function showLoading(show = true) {
    const button = document.querySelector('#confirm-booking-btn');
    if (show) {
        button.textContent = 'PROCESSING...';
        button.style.pointerEvents = 'none';
        button.style.opacity = '0.7';
    } else {
        button.textContent = 'CONFIRM BOOKING';
        button.style.pointerEvents = 'auto';
        button.style.opacity = '1';
    }
}

// Function to show error messages
function showErrors(errors) {
    // Remove existing messages
    const existingMessages = document.querySelectorAll('.booking-error, .booking-message');
    existingMessages.forEach(message => message.remove());

    if (errors.length > 0) {
        const errorDiv = document.createElement('div');
        errorDiv.className = 'booking-error';
        errorDiv.style.cssText = `
            background-color: #f8d7da;
            color: #721c24;
            padding: 15px;
            border: 1px solid #f5c6cb;
            border-radius: 5px;
            margin-bottom: 20px;
        `;

        const errorList = document.createElement('ul');
        errorList.style.margin = '0';
        errorList.style.paddingLeft = '20px';

        errors.forEach(error => {
            const errorItem = document.createElement('li');
            errorItem.textContent = error;
            errorList.appendChild(errorItem);
        });

        errorDiv.appendChild(errorList);

        // Insert before the appropriate button
        const saveCustomerBtn = document.getElementById('save-customer-btn');
        const confirmBookingBtn = document.getElementById('confirm-booking-btn');

        if (saveCustomerBtn && saveCustomerBtn.closest('.card-btn')) {
            const cardBtn = saveCustomerBtn.closest('.card-btn');
            cardBtn.parentNode.insertBefore(errorDiv, cardBtn);
        } else if (confirmBookingBtn && confirmBookingBtn.closest('.card-btn')) {
            const cardBtn = confirmBookingBtn.closest('.card-btn');
            cardBtn.parentNode.insertBefore(errorDiv, cardBtn);
        }

        // Scroll to error
        errorDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// Customer success messages removed - not needed since user is already authenticated

// Function to show payment warning message
function showPaymentWarningMessage() {
    // Remove existing messages
    const existingMessages = document.querySelectorAll('.booking-message, .booking-error');
    existingMessages.forEach(message => message.remove());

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
        <h3 style="margin: 0 0 15px 0; color: #856404; font-size: 18px;">
            Booking Pending Payment
        </h3>
        <p style="margin: 0; font-size: 16px; color: #d63384; font-weight: 500;">
            Your booking will be cancelled after today 7 PM if payment is not completed.
        </p>
    `;

    // Insert before the confirm button
    const cardBtn = document.querySelector('#confirm-booking-btn').closest('.card-btn');
    cardBtn.parentNode.insertBefore(messageDiv, cardBtn);

    // Scroll to message
    messageDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Function to show success message
function showSuccess() {
    alert('Booking confirmed successfully! Redirecting to confirmation page...');
}

// Customer data is already saved - user is authenticated
// No need for additional customer saving functionality

// Function to send booking data without payment (for reservation hold)
async function sendBookingWithoutPayment(bookingData) {
    const maxRetries = 3;
    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            console.log(`Sending booking without payment (attempt ${attempt}/${maxRetries}):`, bookingData);

            const response = await fetch('/api/bookings/hold', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({
                    ...bookingData,
                    status: 'pending_payment',
                    cancellation_time: new Date(new Date().setHours(19, 0, 0, 0)).toISOString()
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                let errorMessage;

                try {
                    const errorJson = JSON.parse(errorText);
                    errorMessage = errorJson.message || errorJson.error || `Server error: ${response.status}`;
                } catch {
                    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
                }

                throw new Error(errorMessage);
            }

            const result = await response.json();

            console.log('Booking hold successful:', result);
            return {
                success: true,
                booking_id: result.booking_id || result.bookingId || result.id,
                message: result.message || 'Booking held successfully',
                data: result
            };

        } catch (error) {
            console.error(`Booking hold attempt ${attempt} failed:`, error);
            lastError = error;

            if (attempt === maxRetries) {
                break;
            }

            const delay = Math.pow(2, attempt) * 1000;
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw new Error(`Failed to hold booking after ${maxRetries} attempts: ${lastError.message}`);
}

// Function to send complete booking data with payment
async function sendCompleteBooking(reservationData) {
    const maxRetries = 3;
    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            console.log(`Sending reservation (attempt ${attempt}/${maxRetries}):`, reservationData);

            const response = await fetch('https://backendtestingportaljolanka.azurewebsites.net/api/Reservation', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify(reservationData)
            });

            if (!response.ok) {
                const errorText = await response.text();
                let errorMessage;

                try {
                    const errorJson = JSON.parse(errorText);
                    errorMessage = errorJson.message || errorJson.error || `Server error: ${response.status}`;
                } catch {
                    errorMessage = `HTTP ${response.status}: ${response.statusText}`;
                }

                throw new Error(errorMessage);
            }

            const result = await response.json();

            console.log('Reservation successful:', result);
            return {
                success: true,
                reservation_id: result.reservationId || result.id || result.reservation_id,
                message: result.message || 'Reservation confirmed successfully',
                data: result
            };

        } catch (error) {
            console.error(`Reservation attempt ${attempt} failed:`, error);
            lastError = error;

            if (attempt === maxRetries) {
                break;
            }

            const delay = Math.pow(2, attempt) * 1000;
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw new Error(`Failed to create reservation after ${maxRetries} attempts: ${lastError.message}`);
}

// Main function to handle booking confirmation
async function confirmBooking() {
    try {
        // Get customer ID from authentication (user is already logged in)
        const customerId = localStorage.getItem('customerId');
        if (!customerId) {
            showErrors(['Authentication error. Please sign in again.']);
            return;
        }
        
        // Set the global customer ID
        savedCustomerId = customerId;

        // Collect booking data
        const urlParams = getUrlParams();
        const personalInfo = getPersonalInfo();
        const paymentInfo = getPaymentInfo();

        // Check method
        const method = (document.querySelector('input[name="payment_method"]:checked')?.value) || 'card';
        const payLaterSelected = document.getElementById('payLaterCheckbox')?.checked === true;
        const isCash = method === 'cash';
        const hasPayment = !payLaterSelected && !isCash && hasPaymentDetails(paymentInfo);

        let isUnpaid = false;
        if (!hasPayment) {
            console.log('Proceeding with unpaid reservation');
            showPaymentWarningMessage();
            isUnpaid = true;
        } else {
            const paymentErrors = validatePaymentDetails(paymentInfo);
            if (paymentErrors.length > 0) {
                showErrors(paymentErrors);
                return;
            }
        }

        // Prepare reservation data according to the sample format
        const reservationData = {
            checkInDate: new Date(urlParams.checkIn).toISOString(),
            checkOutDate: new Date(urlParams.checkOut).toISOString(),
            numberOfGuests: (urlParams.adults + urlParams.children) || 0,
            paymentMethodI_Id: (isUnpaid || isCash) ? 0 : 1,
            createBy: personalInfo.emailAddress || 'online-booking',
            customer_Id: parseInt(savedCustomerId || customerId || '0', 10) || 0,
            mealPlan_id: 5,
            suite_id: 0,
            room_ID: (() => {
                try {
                    const cached = localStorage.getItem('selectedRoomDetails');
                    if (cached) {
                        const arr = JSON.parse(cached);
                        if (Array.isArray(arr) && arr.length > 0 && arr[0].roomId) {
                            return parseInt(arr[0].roomId, 10);
                        }
                    }
                } catch {}
                if (urlParams.roomIds && urlParams.roomIds.length > 0) {
                    return parseInt(urlParams.roomIds[0], 10) || 0;
                }
                return 0;
            })(),
            travalAgency_Id: 0,
            paymentCardDetails_Id: 0
        };

        console.log('Processing reservation with payment...');

        showLoading(true);

        const result = await sendCompleteBooking(reservationData);

        // Handle success
        showSuccess();

        // Create URL parameters for confirmation page
        const confirmationParams = new URLSearchParams({
            bookingId: result.reservation_id,
            checkIn: urlParams.checkIn,
            checkOut: urlParams.checkOut,
            totalAmount: urlParams.totalAmount,
            guests: urlParams.adults + urlParams.children,
            unpaid: (isUnpaid || isCash) ? '1' : '0'
        });

        // Redirect to confirmation page with booking ID
        const confirmationUrl = `confirmation.html?${confirmationParams.toString()}`;
        console.log('Redirecting to:', confirmationUrl);

        // Refresh auth state and set a one-time skip for guard
        try {
            if (customerId) {
                localStorage.setItem('isAuthenticated', 'true');
                localStorage.setItem('authTimestamp', Date.now().toString());
            }
            sessionStorage.setItem('skip_auth_check_once', '1');
        } catch (e) {
            console.warn('Unable to refresh auth state before redirect:', e);
        }

        setTimeout(() => {
            window.location.href = confirmationUrl;
        }, 1500);

    } catch (error) {
        showLoading(false);
        let errorMessage = 'An error occurred while processing your booking. Please try again.';
        if (error.message.includes('Failed to fetch')) {
            errorMessage = 'Unable to connect to the server. Please check your internet connection and try again.';
        } else if (error.message.includes('401')) {
            errorMessage = 'Authentication failed. Please refresh the page and try again.';
        } else if (error.message.includes('400')) {
            errorMessage = 'Invalid booking data. Please check your information and try again.';
        } else if (error.message.includes('500')) {
            errorMessage = 'Server error. Please try again in a few minutes or contact support.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        showErrors([errorMessage]);
        console.error('Booking error:', error);
    }
}

// Function to setup form event listeners
function setupEventListeners() {
    // Handle confirm booking button click
    const confirmButton = document.getElementById('confirm-booking-btn');
    if (confirmButton) {
        confirmButton.addEventListener('click', function(e) {
            e.preventDefault();
            confirmBooking();
        });
    }

    // Pay later checkbox handler
    const payLaterCheckbox = document.getElementById('payLaterCheckbox');
    if (payLaterCheckbox) {
        payLaterCheckbox.addEventListener('change', function() {
            togglePaymentFields(this.checked);
            // If user unchecks pay-later, default to Card
            if (!this.checked) {
                const cardRadio = document.getElementById('payByCard');
                if (cardRadio) cardRadio.checked = true;
            }
        });
    }

    // Payment method radios
    const payByCard = document.getElementById('payByCard');
    const payByCash = document.getElementById('payByCash');
    if (payByCard) {
        payByCard.addEventListener('change', function() {
            if (this.checked) setPaymentMethodUI('card');
        });
    }
    if (payByCash) {
        payByCash.addEventListener('change', function() {
            if (this.checked) setPaymentMethodUI('cash');
        });
    }

    // Handle form submission for payment form
    const paymentForm = document.getElementById('payment-form');
    if (paymentForm) {
        paymentForm.addEventListener('submit', function(e) {
            e.preventDefault();
            confirmBooking();
        });
    }

    // Clear messages when user starts typing in any field
    const inputs = document.querySelectorAll('input, textarea, select');
    inputs.forEach(input => {
        input.addEventListener('input', function() {
            const messages = document.querySelectorAll('.booking-message, .booking-error');
            messages.forEach(message => message.remove());
        });
    });
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', function() {
    updateReservation();
    setupEventListeners();
    setupBookingPageCleanup();
    setupAccountHeader();
    
    // Load customer data if user is authenticated
    loadCustomerData();

    // Initialize payment UI visibility based on selected method
    try {
        const selectedMethod = document.querySelector('input[name="payment_method"]:checked')?.value || 'card';
        setPaymentMethodUI(selectedMethod);
    } catch (e) {
        // no-op
    }
});

// Setup browser close cleanup for booking page
function setupBookingPageCleanup() {
    // Add browser close detection specific to booking page
    window.addEventListener('beforeunload', (event) => {
        handleBookingPageCleanup();
    });

    // Use unload event as backup
    window.addEventListener('unload', () => {
        handleBookingPageCleanup();
    });

    // Use pagehide event for mobile browsers
    window.addEventListener('pagehide', (event) => {
        if (!event.persisted) {
            handleBookingPageCleanup();
        }
    });

    console.log('Booking page cleanup handlers setup');
}

// Handle cleanup when user closes browser on booking page
function handleBookingPageCleanup() {
    try {
        const isAuthenticated = localStorage.getItem('isAuthenticated');
        
        if (!isAuthenticated) {
            // User not authenticated, clear all data
            clearAllBookingData();
            console.log('Browser closing on booking page - user not authenticated, clearing all data');
        } else {
            // User authenticated, preserve auth but clear sensitive booking data
            clearSensitiveBookingData();
            console.log('Browser closing on booking page - user authenticated, clearing sensitive data only');
        }

        // Mark cleanup as completed
        sessionStorage.setItem('booking_cleanup_completed', 'true');

    } catch (error) {
        console.error('Error during booking page cleanup:', error);
    }
}

// Clear all booking-related data
function clearAllBookingData() {
    try {
        const allBookingKeys = [
            'hotelBookingData',
            'hotelBookingTimestamp',
            'selectedRoomDetails',
            'bookingSummary',
            'hotel_booking_cache',
            'redirect_after_login',
            'customerId',
            'userName',
            'isAuthenticated',
            'authTimestamp'
        ];

        allBookingKeys.forEach(key => {
            localStorage.removeItem(key);
        });

        // Clear session storage
        sessionStorage.clear();

        console.log('All booking data cleared');
    } catch (error) {
        console.error('Error clearing all booking data:', error);
    }
}

// Clear only sensitive booking data, preserve authentication
function clearSensitiveBookingData() {
    try {
        const sensitiveKeys = [
            'hotelBookingData',
            'selectedRoomDetails',
            'bookingSummary'
        ];

        sensitiveKeys.forEach(key => {
            localStorage.removeItem(key);
        });

        // Clear sensitive session storage items but keep auth-related ones
        const sessionKeys = Object.keys(sessionStorage);
        sessionKeys.forEach(key => {
            if (key.includes('booking') || key.includes('room') || key.includes('hotel')) {
                sessionStorage.removeItem(key);
            }
        });

        console.log('Sensitive booking data cleared, authentication preserved');
    } catch (error) {
        console.error('Error clearing sensitive booking data:', error);
    }
}

// Setup account header functionality
function setupAccountHeader() {
    const customerId = localStorage.getItem('customerId');
    const isAuthenticated = localStorage.getItem('isAuthenticated');
    const userName = localStorage.getItem('userName');
    const customerFullName = localStorage.getItem('customerFullName');
    const customerEmail = localStorage.getItem('customerEmail');
    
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
            
            if (customerNameDisplay) {
                // Use full name if available, otherwise use username
                customerNameDisplay.textContent = customerFullName || userName || 'Account';
            }
            
            if (customerEmailDisplay) {
                // Use customer email if available, otherwise use username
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

// Update account header with fetched customer data
function updateAccountHeader(customerData) {
    if (!customerData) return;
    
    const customerNameDisplay = document.getElementById('customerNameDisplay');
    const customerEmailDisplay = document.getElementById('customerEmailDisplay');
    
    if (customerNameDisplay && customerData.firstName && customerData.lName) {
        customerNameDisplay.textContent = `${customerData.firstName} ${customerData.lName}`;
    }
    
    if (customerEmailDisplay && customerData.emailAddress) {
        customerEmailDisplay.textContent = customerData.emailAddress;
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
        localStorage.removeItem('customerFullName');
        localStorage.removeItem('customerEmail');
        
        // Clear booking data
        clearSensitiveBookingData();
        
        // Use DataCacheManager if available
        if (window.dataCacheManager) {
            window.dataCacheManager.forceCleanupAllData();
        }
        
        // Redirect to home page
        window.location.href = 'index.html';
    }
}

// Add a cleanup button for manual cleanup (for testing/debugging)
function addManualCleanupButton() {
    // Only add in development/testing environment
    if (window.location.hostname === 'localhost' || window.location.hostname.includes('test')) {
        const cleanupBtn = document.createElement('button');
        cleanupBtn.textContent = 'Clear All Cache (Dev)';
        cleanupBtn.style.cssText = `
            position: fixed;
            top: 10px;
            right: 10px;
            z-index: 9999;
            padding: 10px;
            background: #dc3545;
            color: white;
            border: none;
            border-radius: 5px;
            cursor: pointer;
            font-size: 12px;
        `;
        
        cleanupBtn.addEventListener('click', () => {
            if (confirm('Clear all cached data? This cannot be undone.')) {
                clearAllBookingData();
                if (window.dataCacheManager) {
                    window.dataCacheManager.forceCleanupAllData();
                }
                alert('All cached data cleared!');
                window.location.href = 'index.html';
            }
        });
        
        document.body.appendChild(cleanupBtn);
    }
}

// Updated load countries function
async function loadCountries() {
    try {
        // Fetch countries from your API
        const response = await fetch('https://backendtestingportaljolanka.azurewebsites.net/api/country');
        const data = await response.json();

        // Store countries data globally for later use
        countriesData = data.filter(country => country.status === 1); // Only active countries

        // Get country names and sort them
        const countryNames = countriesData
            .map(country => country.countryName)
            .sort();

        // Find your input field
        const countryInput = document.querySelector('input[placeholder="Country"]');

        // Make sure the input has an id for easier access
        if (!countryInput.id) {
            countryInput.id = 'country';
        }

        // Create datalist for autocomplete
        const existingDatalist = document.getElementById('countries');
        if (existingDatalist) {
            existingDatalist.remove();
        }

        const datalist = document.createElement('datalist');
        datalist.id = 'countries';

        // Add countries to datalist
        countryNames.forEach(countryName => {
            const option = document.createElement('option');
            option.value = countryName;
            datalist.appendChild(option);
        });

        // Connect datalist to input
        countryInput.setAttribute('list', 'countries');
        document.body.appendChild(datalist);

        // Add event listener to validate country selection
        countryInput.addEventListener('change', function() {
            const selectedCountryName = this.value.trim();
            const isValidCountry = countriesData.some(country => country.countryName === selectedCountryName);

            if (selectedCountryName && !isValidCountry) {
                this.setCustomValidity('Please select a valid country from the list');
            } else {
                this.setCustomValidity('');
            }
        });

        // Add input event listener for real-time validation
        countryInput.addEventListener('input', function() {
            const selectedCountryName = this.value.trim();
            if (selectedCountryName) {
                const isValidCountry = countriesData.some(country => country.countryName === selectedCountryName);
                if (!isValidCountry) {
                    this.setCustomValidity('Please select a valid country from the list');
                } else {
                    this.setCustomValidity('');
                }
            } else {
                this.setCustomValidity('');
            }
        });

        console.log('Countries loaded successfully:', countriesData.length, 'countries');

    } catch (error) {
        console.error('Failed to load countries:', error);
        // Error silently handled - country field will still work with manual input
    }
}

// Helper function to get country ID by name (optional - for debugging)
function getCountryIdByName(countryName) {
    const country = countriesData.find(c => c.countryName === countryName);
    return country ? country.countryId : null;
}

// Helper function to get country name by ID (optional - for debugging)
function getCountryNameById(countryId) {
    const country = countriesData.find(c => c.countryId === countryId);
    return country ? country.countryName : null;
}
// Call the function
loadCountries();

function togglePaymentFields(payLater) {
    const paymentSection = document.getElementById('payment-section');
    const fieldIds = ['cardType','cardNumber','cardHolderName','cvc','expiryMonth','expiryYear'];
    const methodRadios = document.querySelectorAll('input[name="payment_method"]');

    // Helper to get the visual container for a field (column div)
    function getFieldContainer(el) {
        if (!el) return null;
        // climb up to the nearest column or form-group
        let node = el.parentElement;
        while (node && node !== paymentSection) {
            if (node.classList && (node.classList.contains('col-md-6') || node.classList.contains('col-md-3') || node.classList.contains('form-group'))) {
                return node;
            }
            node = node.parentElement;
        }
        return null;
    }

    if (payLater) {
        // Hide card inputs and clear/disable values
        fieldIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.value = '';
                el.disabled = true;
                const container = getFieldContainer(el);
                if (container) container.style.display = 'none';
            }
        });
        methodRadios.forEach(r => { r.disabled = true; });
        if (paymentSection) paymentSection.classList.add('pay-later');
    } else {
        // Show/enable card inputs
        fieldIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.disabled = false;
                const container = getFieldContainer(el);
                if (container) container.style.display = '';
            }
        });
        methodRadios.forEach(r => { r.disabled = false; });
        if (paymentSection) paymentSection.classList.remove('pay-later');
    }
}

function setPaymentMethodUI(method) {
    const payLaterCheckbox = document.getElementById('payLaterCheckbox');
    const isCash = method === 'cash';
    if (payLaterCheckbox) {
        payLaterCheckbox.checked = isCash; // cash implies no card now
    }
    togglePaymentFields(isCash); // hide if cash
}


