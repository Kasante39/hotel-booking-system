from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
import database

app = Flask(__name__)
CORS(app)

database.init_db()


# ── Serve frontend ──────────────────────────────────────────────────────────
@app.route('/')
def index():
    return render_template('index.html')


# ── Hostels ─────────────────────────────────────────────────────────────────
@app.route('/api/hostels', methods=['GET'])
def get_hostels():
    try:
        hostels = database.get_all_hostels()
        return jsonify({'success': True, 'hostels': hostels})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ── Room Types ───────────────────────────────────────────────────────────────
@app.route('/api/room-types', methods=['GET'])
def get_room_types():
    try:
        room_types = database.get_all_room_types()
        return jsonify({'success': True, 'room_types': room_types})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/room-types/<int:room_type_id>', methods=['PATCH'])
def update_room_type_price(room_type_id):
    data = request.get_json() or {}
    new_price = data.get('price_per_month')
    if new_price is None:
        return jsonify({'success': False, 'error': 'price_per_month is required'}), 400
    try:
        new_price = float(new_price)
        if new_price < 0:
            raise ValueError("Price cannot be negative")
    except (TypeError, ValueError) as e:
        return jsonify({'success': False, 'error': str(e)}), 400
    try:
        updated = database.update_room_type_price(room_type_id, new_price)
        if not updated:
            return jsonify({'success': False, 'error': 'Room type not found'}), 404
        return jsonify({'success': True, 'room_type': updated})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ── Availability (per hostel) ─────────────────────────────────────────────────
@app.route('/api/availability', methods=['GET'])
def get_availability():
    hostel_id = request.args.get('hostel_id', type=int)
    if not hostel_id:
        return jsonify({'success': False, 'error': 'hostel_id is required'}), 400
    try:
        availability = database.get_availability(hostel_id)
        return jsonify({'success': True, 'availability': availability})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ── Create Booking ────────────────────────────────────────────────────────────
@app.route('/api/bookings', methods=['POST'])
def create_booking():
    data = request.get_json() or {}
    required = ['hostel_id', 'room_type_id', 'student_name', 'student_email',
                'student_phone', 'matric_number', 'move_in_date']
    missing = [f for f in required if not data.get(f)]
    if missing:
        return jsonify({'success': False, 'error': f"Missing fields: {', '.join(missing)}"}), 400

    try:
        booking = database.create_booking(
            hostel_id=int(data['hostel_id']),
            room_type_id=int(data['room_type_id']),
            student_name=data['student_name'].strip(),
            student_email=data['student_email'].strip(),
            student_phone=data['student_phone'].strip(),
            matric_number=data['matric_number'].strip(),
            move_in_date=data['move_in_date'].strip(),
            notes=data.get('notes', '').strip()
        )
        return jsonify({'success': True, 'booking': booking}), 201
    except ValueError as e:
        return jsonify({'success': False, 'error': str(e)}), 409
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ── Get All Bookings (admin) ───────────────────────────────────────────────────
@app.route('/api/bookings', methods=['GET'])
def get_all_bookings():
    status = request.args.get('status')
    hostel_id = request.args.get('hostel_id', type=int)
    try:
        bookings = database.get_all_bookings(status=status, hostel_id=hostel_id)
        return jsonify({'success': True, 'bookings': bookings})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ── Lookup: by reference code or by email ─────────────────────────────────────
@app.route('/api/bookings/lookup', methods=['GET'])
def lookup_booking():
    ref = request.args.get('ref', '').strip()
    email = request.args.get('email', '').strip()

    if not ref and not email:
        return jsonify({'success': False, 'error': 'Provide ref or email'}), 400

    try:
        if ref:
            booking = database.get_booking_by_ref(ref)
            if not booking:
                return jsonify({'success': False, 'error': 'No booking found with that reference code.'}), 404
            return jsonify({'success': True, 'bookings': [booking]})
        else:
            bookings = database.get_bookings_by_email(email)
            if not bookings:
                return jsonify({'success': False, 'error': 'No bookings found for that email address.'}), 404
            return jsonify({'success': True, 'bookings': bookings})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ── Update Booking Status ─────────────────────────────────────────────────────
@app.route('/api/bookings/<int:booking_id>', methods=['PATCH'])
def update_booking(booking_id):
    data = request.get_json() or {}
    new_status = data.get('status')
    if new_status not in ('confirmed', 'cancelled', 'completed'):
        return jsonify({'success': False, 'error': 'Invalid status'}), 400
    try:
        updated = database.update_booking_status(booking_id, new_status)
        if not updated:
            return jsonify({'success': False, 'error': 'Booking not found'}), 404
        return jsonify({'success': True, 'booking': updated})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ── Dashboard Stats ────────────────────────────────────────────────────────────
@app.route('/api/bookings/clear', methods=['DELETE'])
def clear_all_bookings():
    try:
        database.clear_all_bookings()
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/stats', methods=['GET'])
def get_stats():
    try:
        stats = database.get_stats()
        return jsonify({'success': True, 'stats': stats})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
