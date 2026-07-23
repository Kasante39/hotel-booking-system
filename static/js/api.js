const API = {
    async _fetch(url, options = {}) {
        options.cache = options.cache || 'no-store';
        const res = await fetch(url, options);
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'An unexpected error occurred.');
        return data;
    },

    getHostels: () => API._fetch('/api/hostels').then(d => d.hostels),

    getRoomTypes: () => API._fetch('/api/room-types').then(d => d.room_types),

    getAvailability: (hostelId) =>
        API._fetch(`/api/availability?hostel_id=${hostelId}`).then(d => d.availability),

    createBooking: (payload) =>
        API._fetch('/api/bookings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        }).then(d => d.booking),

    getAllBookings: (status = '', hostelId = '') => {
        let url = '/api/bookings?';
        if (status) url += `status=${encodeURIComponent(status)}&`;
        if (hostelId) url += `hostel_id=${encodeURIComponent(hostelId)}`;
        return API._fetch(url).then(d => d.bookings);
    },

    lookupByRef: (ref) =>
        API._fetch(`/api/bookings/lookup?ref=${encodeURIComponent(ref)}`).then(d => d.bookings),

    lookupByEmail: (email) =>
        API._fetch(`/api/bookings/lookup?email=${encodeURIComponent(email)}`).then(d => d.bookings),

    updateStatus: (id, status) =>
        API._fetch(`/api/bookings/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
        }).then(d => d.booking),

    updateRoomTypePrice: (id, price) =>
        API._fetch(`/api/room-types/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ price_per_month: price })
        }).then(d => d.room_type),

    getStats: () => API._fetch('/api/stats').then(d => d.stats),

    clearBookings: () => API._fetch('/api/bookings/clear', { method: 'DELETE' }),
};
