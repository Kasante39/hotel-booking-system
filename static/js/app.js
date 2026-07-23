/* ───────────────────────────────────────────────────────────────────────────
   HOSTEL BOOKING MODULE — app.js
   State-driven SPA controller for Booking Wizard, History, and Admin views.
─────────────────────────────────────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {

    // ── State ────────────────────────────────────────────────────────────────
    const S = {
        step: 1,
        hostels: [],
        roomTypes: [],
        availability: [],
        selectedHostel: null,
        selectedRoomType: null,
        confirmedBooking: null,
    };

    // ── DOM refs ─────────────────────────────────────────────────────────────
    const $ = id => document.getElementById(id);
    const views = document.querySelectorAll('.view');
    const navBtns = document.querySelectorAll('.nav-pill');
    const steps = document.querySelectorAll('.step');
    const panels = document.querySelectorAll('.step-panel');

    // ── Bootstrap ─────────────────────────────────────────────────────────────
    (async () => {
        const year = new Date().getFullYear();
        const month = new Date().getMonth();
        const acYear = month >= 7 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
        const badge = $('academic-year-badge');
        if (badge) badge.innerText = `Academic Year: ${acYear}`;

        setupNav();
        setupLookupTabs();
        setupLookupListeners();
        setupAdminListeners();
        await loadWizardData();
        renderStep(1);
    })();

    // ── Navigation ────────────────────────────────────────────────────────────
    function setupNav() {
        navBtns.forEach(btn => {
            btn.addEventListener('click', async () => {
                const target = btn.dataset.view;
                navBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                views.forEach(v => v.classList.remove('active'));
                $(`view-${target}`).classList.add('active');
                if (target === 'admin') await loadAdminDashboard();
            });
        });
    }

    // ── Step Wizard ───────────────────────────────────────────────────────────
    function renderStep(n) {
        S.step = n;
        steps.forEach((s, i) => {
            s.classList.remove('active', 'done');
            if (i + 1 === n) s.classList.add('active');
            if (i + 1 < n) s.classList.add('done');
        });
        panels.forEach((p, i) => {
            p.style.display = (i + 1 === n) ? 'block' : 'none';
        });
        if (n === 2) renderRoomTypes();
        if (n === 3) renderSummary();
    }

    // Wire wizard navigation buttons
    $('btn-next-1').addEventListener('click', () => {
        if (!S.selectedHostel) return toast('Please select a hostel first.', 'error');
        renderStep(2);
    });
    $('btn-back-2').addEventListener('click', () => renderStep(1));
    $('btn-next-2').addEventListener('click', () => {
        if (!S.selectedRoomType) return toast('Please select a room type.', 'error');
        renderStep(3);
    });
    $('btn-back-3').addEventListener('click', () => renderStep(2));
    $('btn-submit').addEventListener('click', submitBooking);
    $('btn-new-booking').addEventListener('click', resetWizard);

    // ── Load initial data ─────────────────────────────────────────────────────
    async function loadWizardData() {
        try {
            S.hostels = await API.getHostels();
            renderHostels();
        } catch (e) { toast(e.message, 'error'); }
    }

    // ── STEP 1: Render Hostels ────────────────────────────────────────────────
    const hostelIcons = ['𝕊𝕋', '𝕍𝕋', '𝔽ℝ', '𝕃𝕀', '𝔽𝕃𝕋'];
    function renderHostels() {
        const grid = $('hostels-grid');
        grid.innerHTML = '';
        S.hostels.forEach((h, idx) => {
            const tags = (h.amenities || '').split(',').map(a => a.trim()).filter(Boolean);
            const card = el('div', 'hostel-card' + (S.selectedHostel?.id === h.id ? ' selected' : ''));
            card.innerHTML = `
                <div class="hostel-badge">✓</div>
                <div class="hostel-icon">${hostelIcons[idx % hostelIcons.length]}</div>
                <div class="hostel-name">${esc(h.name)}</div>
                <div class="hostel-location"> ${esc(h.location)}</div>
                <div class="hostel-desc">${esc(h.description)}</div>
                <div class="hostel-amenities">
                    ${tags.map(t => `<span class="amenity-tag">${esc(t)}</span>`).join('')}
                </div>
            `;
            card.addEventListener('click', async () => {
                S.selectedHostel = h;
                S.selectedRoomType = null;
                $('btn-next-1').disabled = false;
                document.querySelectorAll('.hostel-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                // Pre-fetch availability silently
                try { S.availability = await API.getAvailability(h.id); } catch (_) { }
            });
            grid.appendChild(card);
        });
    }

    // ── STEP 2: Render Room Types with availability ───────────────────────────
    async function renderRoomTypes() {
        const grid = $('room-grid');
        grid.innerHTML = '<div class="loading-box"><div class="spinner"></div> Checking availability…</div>';
        try {
            if (S.selectedHostel) {
                S.availability = await API.getAvailability(S.selectedHostel.id);
            }
            grid.innerHTML = '';
            S.availability.forEach(rt => {
                const card = el('div', 'room-card' + (!rt.available ? ' unavailable' : '') + (S.selectedRoomType?.id === rt.id ? ' selected' : ''));
                const slotsClass = rt.available_slots > 10 ? 'room-slots' : rt.available_slots > 0 ? 'room-slots low' : 'room-slots none';
                const slotsText = rt.available_slots > 0
                    ? `${rt.available_slots} slot${rt.available_slots > 1 ? 's' : ''} available`
                    : 'No slots available';

                card.innerHTML = `
                    <div class="room-selected-check">✓</div>
                    <div class="room-occupancy">${rt.occupancy}</div>
                    <div class="room-label">${esc(rt.label)}</div>
                    <div class="room-desc">${esc(rt.description)}</div>
                    <div class="room-price">GH₵${Number(rt.price_per_month).toLocaleString()}<small>/year</small></div>
                    <div class="${slotsClass}">${slotsText}</div>
                `;

                if (rt.available) {
                    card.addEventListener('click', () => {
                        S.selectedRoomType = rt;
                        $('btn-next-2').disabled = false;
                        document.querySelectorAll('.room-card').forEach(c => c.classList.remove('selected'));
                        card.classList.add('selected');
                    });
                }
                grid.appendChild(card);
            });
        } catch (e) {
            grid.innerHTML = `<p style="color:var(--red)">${esc(e.message)}</p>`;
        }
    }

    // ── STEP 3: Booking Summary + Form ───────────────────────────────────────
    function renderSummary() {
        const h = S.selectedHostel;
        const rt = S.selectedRoomType;
        if (!h || !rt) return;
        $('summary-content').innerHTML = `
            <div class="summary-row">
                <span>Hostel</span>
                <strong>${esc(h.name)}</strong>
            </div>
            <div class="summary-row">
                <span>Location</span>
                <strong>${esc(h.location)}</strong>
            </div>
            <div class="summary-row">
                <span>Room Type</span>
                <strong>${esc(rt.label)}</strong>
            </div>
            <div class="summary-row">
                <span>Occupancy</span>
                <strong>${rt.occupancy} ${rt.occupancy === 1 ? 'person' : 'persons'}</strong>
            </div>
            <div class="summary-row total">
                <span>Price (per year)</span>
                <strong>GH₵${Number(rt.price_per_month).toLocaleString()}</strong>
            </div>
        `;
    }

    // ── STEP 3: Form Submission ───────────────────────────────────────────────
    async function submitBooking() {
        const name = $('f-name').value.trim();
        const email = $('f-email').value.trim();
        const phone = $('f-phone').value.trim();
        const matric = $('f-matric').value.trim();
        const date = $('f-date').value.trim();
        const notes = $('f-notes').value.trim();

        if (!name || !email || !phone || !matric || !date) {
            return toast('Please fill in all required fields.', 'error');
        }

        const btn = $('btn-submit');
        btn.disabled = true;
        btn.innerHTML = '<div class="spinner"></div> Processing…';

        try {
            const booking = await API.createBooking({
                hostel_id: S.selectedHostel.id,
                room_type_id: S.selectedRoomType.id,
                student_name: name,
                student_email: email,
                student_phone: phone,
                matric_number: matric,
                move_in_date: date,
                notes
            });
            S.confirmedBooking = booking;
            renderReceipt(booking);
            renderStep(4);
            toast('Booking confirmed successfully!', 'success');
        } catch (e) {
            toast(e.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '🚀 Confirm Booking';
        }
    }

    function resetWizard() {
        S.selectedHostel = null;
        S.selectedRoomType = null;
        S.confirmedBooking = null;
        $('btn-next-1').disabled = true;
        $('btn-next-2').disabled = true;
        ['f-name', 'f-email', 'f-phone', 'f-matric', 'f-notes'].forEach(id => { $(id).value = ''; });
        $('f-date').value = '';
        renderHostels();
        renderStep(1);
    }

    // ── STEP 4: Confirmation Receipt ─────────────────────────────────────────
    function renderReceipt(b) {
        $('receipt-wrap').innerHTML = `
            <div class="receipt">
                <span class="receipt-emoji"></span>
                <div class="receipt-title">Booking Confirmed!</div>
                <div class="receipt-subtitle">Your hostel room has been reserved. Save your reference code below.</div>
                <div class="ref-code">${esc(b.reference_code)}</div>
                <p style="font-size:0.8rem;color:var(--text-2);margin-bottom:1rem;">Use this code to look up or manage your booking.</p>
                <div class="receipt-meta">
                    <div class="receipt-field"><span>Student Name</span><strong>${esc(b.student_name)}</strong></div>
                    <div class="receipt-field"><span>Matric Number</span><strong>${esc(b.matric_number)}</strong></div>
                    <div class="receipt-field"><span>Hostel</span><strong>${esc(b.hostel_name)}</strong></div>
                    <div class="receipt-field"><span>Room Type</span><strong>${esc(b.room_label)}</strong></div>
                    <div class="receipt-field"><span>Move-in Date</span><strong>${esc(b.move_in_date)}</strong></div>
                    <div class="receipt-field"><span>Annual Price</span><strong>GH₵${Number(b.price_per_month).toLocaleString()}</strong></div>
                    <div class="receipt-field"><span>Status</span><strong><span class="badge badge-confirmed">✓ Confirmed</span></strong></div>
                    <div class="receipt-field"><span>Booked On</span><strong>${esc(b.created_at)}</strong></div>
                </div>
                <div class="receipt-actions">
                    <button class="btn btn-ghost" onclick="window.print()">🖨️ Print Receipt</button>
                    <button class="btn btn-primary" onclick="navigator.clipboard.writeText('${esc(b.reference_code)}').then(()=>alert('Reference code copied!'))">📋 Copy Ref Code</button>
                </div>
            </div>
        `;
    }

    // ── BOOKING HISTORY / LOOKUP ──────────────────────────────────────────────
    function setupLookupTabs() {
        document.querySelectorAll('.lookup-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.lookup-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                document.querySelectorAll('.lookup-form').forEach(f => f.style.display = 'none');
                $(`lookup-form-${tab.dataset.mode}`).style.display = 'block';
                $('history-results').innerHTML = '';
            });
        });
    }

    function setupLookupListeners() {
        $('btn-lookup-ref').addEventListener('click', async () => {
            const ref = $('input-ref').value.trim();
            if (!ref) return toast('Enter a reference code.', 'error');
            try {
                const bookings = await API.lookupByRef(ref);
                renderHistoryCards(bookings);
            } catch (e) { renderLookupError(e.message); }
        });

        $('btn-lookup-email').addEventListener('click', async () => {
            const email = $('input-email').value.trim();
            if (!email) return toast('Enter an email address.', 'error');
            try {
                const bookings = await API.lookupByEmail(email);
                renderHistoryCards(bookings);
            } catch (e) { renderLookupError(e.message); }
        });
    }

    function renderLookupError(msg) {
        $('history-results').innerHTML = `
            <div class="empty-state">
                <span class="emoji">🔍</span>
                <p>${esc(msg)}</p>
            </div>`;
    }

    function renderHistoryCards(bookings) {
        const wrap = $('history-results');
        if (!bookings.length) return renderLookupError('No bookings found.');
        wrap.innerHTML = bookings.map(b => {
            const badgeClass = `badge-${b.status}`;
            return `
                <div class="history-card">
                    <div class="history-header">
                        <div class="history-ref">${esc(b.reference_code)}</div>
                        <span class="badge ${badgeClass}">${b.status}</span>
                    </div>
                    <div class="history-grid">
                        <div class="history-item"><span>Hostel</span><strong>${esc(b.hostel_name)}</strong></div>
                        <div class="history-item"><span>Room Type</span><strong>${esc(b.room_label)}</strong></div>
                        <div class="history-item"><span>Move-in Date</span><strong>${esc(b.move_in_date)}</strong></div>
                        <div class="history-item"><span>Annual Price</span><strong>GH₵${Number(b.price_per_month).toLocaleString()}</strong></div>
                        <div class="history-item"><span>Student Name</span><strong>${esc(b.student_name)}</strong></div>
                        <div class="history-item"><span>Matric No.</span><strong>${esc(b.matric_number)}</strong></div>
                    </div>
                    ${b.status === 'confirmed' ? `
                    <div class="history-actions">
                        <button class="btn btn-sm btn-danger" onclick="cancelBooking(${b.id})">Cancel Booking</button>
                    </div>` : ''}
                </div>
            `;
        }).join('');
    }

    window.cancelBooking = async function (id) {
        if (!confirm('Are you sure you want to cancel this booking?')) return;
        try {
            await API.updateStatus(id, 'cancelled');
            toast('Booking cancelled.', 'success');
            // Re-run last search
            const activeTab = document.querySelector('.lookup-tab.active');
            if (activeTab?.dataset.mode === 'ref') $('btn-lookup-ref').click();
            else $('btn-lookup-email').click();
        } catch (e) { toast(e.message, 'error'); }
    };

    // ── ADMIN DASHBOARD ──────────────────────────────────────────────────────
    function setupAdminListeners() {
        $('admin-status-filter').addEventListener('change', loadAdminDashboard);
        $('admin-hostel-filter').addEventListener('change', loadAdminDashboard);

        $('btn-reset-admin').addEventListener('click', async (e) => {
            if (!confirm('Are you sure you want to delete ALL bookings and reset the dashboard to zero? This cannot be undone.')) return;
            const btn = e.target;
            btn.disabled = true;
            btn.innerHTML = 'Resetting...';
            try {
                await API.clearBookings();
                await loadAdminDashboard();
                toast('Database reset to zero.', 'success');
            } catch (err) {
                toast(err.message, 'error');
            } finally {
                btn.innerHTML = 'Reset Data';
                btn.disabled = false;
            }
        });

        $('btn-refresh-admin').addEventListener('click', async (e) => {
            const btn = e.target;
            btn.disabled = true;
            btn.innerHTML = 'Refreshing...';
            await loadAdminDashboard();
            btn.innerHTML = 'Refresh';
            btn.disabled = false;
            toast('Dashboard refreshed!', 'success');
        });
    }

    async function loadAdminDashboard() {
        const status = $('admin-status-filter').value;
        const hostelId = $('admin-hostel-filter').value;
        try {
            const [stats, bookings, roomTypes, hostels] = await Promise.all([
                API.getStats(),
                API.getAllBookings(status, hostelId),
                API.getRoomTypes(),
                S.hostels.length ? Promise.resolve(S.hostels) : API.getHostels()
            ]);
            if (!S.hostels.length) {
                S.hostels = hostels;
                const sel = $('admin-hostel-filter');
                hostels.forEach(h => {
                    const opt = document.createElement('option');
                    opt.value = h.id; opt.text = h.name;
                    sel.appendChild(opt);
                });
            }
            renderMetrics(stats);
            renderAdminTable(bookings);
            renderPriceManagement(roomTypes);
        } catch (e) { toast(e.message, 'error'); }
    }

    function renderPriceManagement(roomTypes) {
        const wrap = $('admin-price-grid');
        wrap.innerHTML = roomTypes.map(rt => `
            <div class="price-card">
                <div class="price-card-header">
                    <div>
                        <div class="price-card-label">${esc(rt.label)}</div>
                        <div class="price-card-occ">${rt.occupancy}-person room</div>
                    </div>
                </div>
                <div class="price-input-row">
                    <span class="price-prefix">GH&#8373;</span>
                    <input
                        type="number"
                        class="price-input"
                        id="price-input-${rt.id}"
                        value="${Number(rt.price_per_month).toFixed(2)}"
                        min="0" step="0.01"
                        placeholder="Enter new price">
                    <button class="btn btn-sm btn-amber" onclick="savePrice(${rt.id})">Save</button>
                </div>
                <div class="price-save-note">Current: GH&#8373;${Number(rt.price_per_month).toLocaleString()} / year</div>
            </div>
        `).join('');
    }

    window.savePrice = async function (id) {
        const input = $(`price-input-${id}`);
        const newPrice = parseFloat(input.value);
        if (isNaN(newPrice) || newPrice < 0) {
            return toast('Enter a valid positive price.', 'error');
        }
        try {
            const updated = await API.updateRoomTypePrice(id, newPrice);
            toast(`Price updated: GH\u20B5${Number(updated.price_per_month).toLocaleString()}/yr`, 'success');
            // Refresh S.roomTypes so wizard also sees new price
            S.availability = [];
            loadAdminDashboard();
        } catch (e) { toast(e.message, 'error'); }
    };

    function renderMetrics(s) {
        $('admin-metrics').innerHTML = `
            <div class="metric">
                <div><div class="metric-val">${s.total_bookings}</div><div class="metric-key">Total Bookings</div></div>
            </div>
            <div class="metric">
                <div><div class="metric-val">${s.confirmed}</div><div class="metric-key">Confirmed</div></div>
            </div>
            <div class="metric">
                <div><div class="metric-val">${s.cancelled}</div><div class="metric-key">Cancelled</div></div>
            </div>
            <div class="metric">
                <div><div class="metric-val">GH₵${Number(s.total_revenue).toLocaleString()}</div><div class="metric-key">Total Revenue</div></div>
            </div>
        `;
    }

    function renderAdminTable(bookings) {
        const tbody = $('admin-tbody');
        if (!bookings.length) {
            tbody.innerHTML = `<tr><td colspan="8">
                <div class="empty-state" style="padding:2rem 0;">
                    <span class="emoji">📭</span>
                    <p>No bookings match the selected filters.</p>
                </div></td></tr>`;
            return;
        }
        tbody.innerHTML = bookings.map(b => `
            <tr>
                <td><strong style="font-family:monospace;color:var(--primary);">${esc(b.reference_code)}</strong></td>
                <td>${esc(b.student_name)}<small>${esc(b.matric_number)}</small></td>
                <td>${esc(b.hostel_name)}</td>
                <td>${esc(b.room_label)}</td>
                <td>${esc(b.move_in_date)}</td>
                <td>GH₵${Number(b.price_per_month).toLocaleString()}</td>
                <td><span class="badge badge-${b.status}">${b.status}</span></td>
                <td>
                    <div style="display:flex;gap:5px;">
                        ${b.status === 'confirmed' ? `
                            <button class="btn btn-sm btn-success" onclick="adminUpdate(${b.id},'completed')">✔ Done</button>
                            <button class="btn btn-sm btn-danger"  onclick="adminUpdate(${b.id},'cancelled')">✕ Cancel</button>
                        ` : '–'}
                    </div>
                </td>
            </tr>
        `).join('');
    }

    window.adminUpdate = async function (id, status) {
        try {
            await API.updateStatus(id, status);
            toast(`Booking updated to "${status}".`, 'success');
            loadAdminDashboard();
        } catch (e) { toast(e.message, 'error'); }
    };

    // ── Helpers ───────────────────────────────────────────────────────────────
    function el(tag, cls) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        return e;
    }

    function esc(str) {
        if (str == null) return '';
        return String(str).replace(/[&<>"']/g, m =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m])
        );
    }

    function toast(msg, type = 'info') {
        const shelf = $('toast-shelf');
        const t = el('div', `toast toast-${type}`);
        t.innerHTML = `<span>${type === 'error' ? '⚠️' : '✅'}</span><span>${esc(msg)}</span>`;
        shelf.appendChild(t);
        setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.35s'; setTimeout(() => t.remove(), 350); }, 4000);
    }

    // Expose toast globally for inline onclick handlers
    window._toast = toast;
});
