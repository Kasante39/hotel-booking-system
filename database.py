import sqlite3
import os
import random
import string
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(__file__), 'booking.db')


def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    cursor = conn.cursor()

    # --- Hostels Table ---
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS hostels (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            location TEXT NOT NULL,
            description TEXT,
            amenities TEXT,
            image_url TEXT,
            active INTEGER DEFAULT 1
        )
    ''')

    # --- Room Types Table ---
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS room_types (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            label TEXT NOT NULL,
            occupancy INTEGER NOT NULL,
            price_per_month REAL NOT NULL,
            description TEXT
        )
    ''')

    # --- Rooms Table (each hostel has rooms of each type) ---
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS rooms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            hostel_id INTEGER NOT NULL,
            room_type_id INTEGER NOT NULL,
            room_number TEXT NOT NULL,
            total_slots INTEGER NOT NULL,
            FOREIGN KEY (hostel_id) REFERENCES hostels(id),
            FOREIGN KEY (room_type_id) REFERENCES room_types(id)
        )
    ''')

    # --- Bookings Table ---
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reference_code TEXT UNIQUE NOT NULL,
            hostel_id INTEGER NOT NULL,
            room_type_id INTEGER NOT NULL,
            student_name TEXT NOT NULL,
            student_email TEXT NOT NULL,
            student_phone TEXT NOT NULL,
            matric_number TEXT NOT NULL,
            move_in_date TEXT NOT NULL,
            notes TEXT,
            status TEXT DEFAULT 'confirmed',
            created_at TEXT NOT NULL,
            FOREIGN KEY (hostel_id) REFERENCES hostels(id),
            FOREIGN KEY (room_type_id) REFERENCES room_types(id)
        )
    ''')

    # --- Seed Hostels if empty ---
    cursor.execute('SELECT COUNT(*) FROM hostels')
    if cursor.fetchone()[0] == 0:
        hostels = [
            ("St. Theresa's", "University Campus, Block A", "A serene and well-managed hostel with 24/7 security and clean facilities.", "Security, Water, Electricity, Laundry"),
            ("Victory Towers", "University Campus, Block B", "Modern high-rise hostel with excellent amenities and great community vibe.", "Wi-Fi, Security, Water, Common Room, Electricity"),
            ("Fortune Royal", "University Campus, Block C", "Premium hostel with spacious rooms and reliable utilities throughout.", "Security, Water, Electricity, Parking, Cafeteria"),
            ("Lienda Hostel", "Off-Campus, 5 mins from gate", "Affordable, cozy hostel close to campus with friendly management.", "Water, Electricity, Security, Kitchen"),
            ("Flint", "Off-Campus, 10 mins from gate", "Budget-friendly hostel with essential amenities for focused student life.", "Water, Electricity, Security"),
        ]
        cursor.executemany('''
            INSERT INTO hostels (name, location, description, amenities)
            VALUES (?, ?, ?, ?)
        ''', hostels)

    # --- Seed Room Types if empty ---
    cursor.execute('SELECT COUNT(*) FROM room_types')
    if cursor.fetchone()[0] == 0:
        room_types = [
            ("1-in-1 Room", 1, 85000.00, "Fully private single occupancy room. Ideal for maximum privacy and comfort."),
            ("2-in-1 Room", 2, 55000.00, "Shared room for 2 students with separate study areas and wardrobes."),
            ("3-in-1 Room", 3, 40000.00, "Shared room for 3 students. Spacious with bunk & single bed arrangements."),
            ("4-in-1 Room", 4, 30000.00, "Shared room for 4 students. Most affordable option with full bunk beds."),
        ]
        cursor.executemany('''
            INSERT INTO room_types (label, occupancy, price_per_month, description)
            VALUES (?, ?, ?, ?)
        ''', room_types)

    conn.commit()
    conn.close()


def generate_reference_code():
    chars = string.ascii_uppercase + string.digits
    return "HST-" + ''.join(random.choices(chars, k=6))


# --- Hostel Queries ---
def get_all_hostels():
    conn = get_db()
    rows = conn.execute('SELECT * FROM hostels WHERE active = 1 ORDER BY id').fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_hostel_by_id(hostel_id):
    conn = get_db()
    row = conn.execute('SELECT * FROM hostels WHERE id = ?', (hostel_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


# --- Room Type Queries ---
def get_all_room_types():
    conn = get_db()
    rows = conn.execute('SELECT * FROM room_types ORDER BY occupancy').fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_room_type_by_id(room_type_id):
    conn = get_db()
    row = conn.execute('SELECT * FROM room_types WHERE id = ?', (room_type_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def update_room_type_price(room_type_id, new_price):
    conn = get_db()
    conn.execute('UPDATE room_types SET price_per_month = ? WHERE id = ?', (new_price, room_type_id))
    conn.commit()
    conn.close()
    return get_room_type_by_id(room_type_id)


# --- Availability ---
def count_active_bookings(hostel_id, room_type_id):
    """Count non-cancelled bookings for a specific hostel + room_type combo."""
    conn = get_db()
    row = conn.execute('''
        SELECT COUNT(*) FROM bookings
        WHERE hostel_id = ? AND room_type_id = ? AND status != 'cancelled'
    ''', (hostel_id, room_type_id)).fetchone()
    conn.close()
    return row[0] if row else 0


def get_availability(hostel_id):
    """For a hostel, return each room type with occupancy capacity and current booking count."""
    room_types = get_all_room_types()
    result = []
    for rt in room_types:
        booked = count_active_bookings(hostel_id, rt['id'])
        # Allow up to 20 rooms per type per hostel (placeholder capacity)
        capacity = 20
        available_slots = max(0, capacity - booked)
        result.append({
            **rt,
            'booked': booked,
            'capacity': capacity,
            'available_slots': available_slots,
            'available': available_slots > 0
        })
    return result


# --- Booking CRUD ---
def create_booking(hostel_id, room_type_id, student_name, student_email,
                   student_phone, matric_number, move_in_date, notes=''):
    rt = get_room_type_by_id(room_type_id)
    if not rt:
        raise ValueError("Invalid room type selected.")

    # Check capacity
    booked = count_active_bookings(hostel_id, room_type_id)
    if booked >= 20:
        raise ValueError("Sorry, no more slots available for this room type at the selected hostel.")

    conn = get_db()
    ref_code = generate_reference_code()

    # Ensure uniqueness
    while conn.execute('SELECT id FROM bookings WHERE reference_code = ?', (ref_code,)).fetchone():
        ref_code = generate_reference_code()

    created_at = datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')
    cursor = conn.execute('''
        INSERT INTO bookings
        (reference_code, hostel_id, room_type_id, student_name, student_email,
         student_phone, matric_number, move_in_date, notes, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)
    ''', (ref_code, hostel_id, room_type_id, student_name, student_email,
          student_phone, matric_number, move_in_date, notes, created_at))
    booking_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return get_booking_by_id(booking_id)


def _booking_row_to_dict(row):
    return dict(row) if row else None


def get_booking_by_id(booking_id):
    conn = get_db()
    row = conn.execute('''
        SELECT b.*, h.name as hostel_name, h.location as hostel_location,
               rt.label as room_label, rt.occupancy, rt.price_per_month
        FROM bookings b
        JOIN hostels h ON b.hostel_id = h.id
        JOIN room_types rt ON b.room_type_id = rt.id
        WHERE b.id = ?
    ''', (booking_id,)).fetchone()
    conn.close()
    return _booking_row_to_dict(row)


def get_booking_by_ref(ref_code):
    conn = get_db()
    row = conn.execute('''
        SELECT b.*, h.name as hostel_name, h.location as hostel_location,
               rt.label as room_label, rt.occupancy, rt.price_per_month
        FROM bookings b
        JOIN hostels h ON b.hostel_id = h.id
        JOIN room_types rt ON b.room_type_id = rt.id
        WHERE UPPER(b.reference_code) = UPPER(?)
    ''', (ref_code.strip(),)).fetchone()
    conn.close()
    return _booking_row_to_dict(row)


def get_bookings_by_email(email):
    conn = get_db()
    rows = conn.execute('''
        SELECT b.*, h.name as hostel_name, h.location as hostel_location,
               rt.label as room_label, rt.occupancy, rt.price_per_month
        FROM bookings b
        JOIN hostels h ON b.hostel_id = h.id
        JOIN room_types rt ON b.room_type_id = rt.id
        WHERE LOWER(b.student_email) = LOWER(?)
        ORDER BY b.created_at DESC
    ''', (email.strip(),)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_all_bookings(status=None, hostel_id=None):
    conn = get_db()
    query = '''
        SELECT b.*, h.name as hostel_name, h.location as hostel_location,
               rt.label as room_label, rt.occupancy, rt.price_per_month
        FROM bookings b
        JOIN hostels h ON b.hostel_id = h.id
        JOIN room_types rt ON b.room_type_id = rt.id
        WHERE 1=1
    '''
    params = []
    if status:
        query += " AND b.status = ?"
        params.append(status)
    if hostel_id:
        query += " AND b.hostel_id = ?"
        params.append(hostel_id)
    query += " ORDER BY b.created_at DESC"

    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def update_booking_status(booking_id, new_status):
    conn = get_db()
    conn.execute('UPDATE bookings SET status = ? WHERE id = ?', (new_status, booking_id))
    conn.commit()
    conn.close()
    return get_booking_by_id(booking_id)


def get_stats():
    conn = get_db()
    total = conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]
    confirmed = conn.execute("SELECT COUNT(*) FROM bookings WHERE status = 'confirmed'").fetchone()[0]
    cancelled = conn.execute("SELECT COUNT(*) FROM bookings WHERE status = 'cancelled'").fetchone()[0]
    completed = conn.execute("SELECT COUNT(*) FROM bookings WHERE status = 'completed'").fetchone()[0]

    revenue_row = conn.execute('''
        SELECT SUM(rt.price_per_month)
        FROM bookings b JOIN room_types rt ON b.room_type_id = rt.id
        WHERE b.status IN ('confirmed', 'completed')
    ''').fetchone()
    revenue = revenue_row[0] if revenue_row and revenue_row[0] else 0.0

    # Per-hostel breakdown
    hostel_breakdown = conn.execute('''
        SELECT h.name, COUNT(b.id) as count
        FROM bookings b JOIN hostels h ON b.hostel_id = h.id
        WHERE b.status != 'cancelled'
        GROUP BY b.hostel_id
        ORDER BY count DESC
    ''').fetchall()

    conn.close()
    return {
        'total_bookings': total,
        'confirmed': confirmed,
        'cancelled': cancelled,
        'completed': completed,
        'total_revenue': revenue,
        'hostel_breakdown': [dict(r) for r in hostel_breakdown]
    }


def clear_all_bookings():
    conn = get_db()
    conn.execute('DELETE FROM bookings')
    conn.commit()
    conn.close()
