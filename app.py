from flask import Flask, render_template, request, jsonify
import sqlite3
from pathlib import Path
from datetime import date, datetime, timedelta
import calendar
import os

app = Flask(__name__)

# Database configuration
if os.environ.get("DB_PATH"):
    DB_PATH = Path(os.environ["DB_PATH"])
else:
    DB_PATH = Path(__file__).with_name("expenses.db")

DB_PATH.parent.mkdir(parents=True, exist_ok=True)


# ==========================================
# EXPENSE CATEGORIES
# ==========================================

CATEGORIES = {
    "Food": [
        "restaurant", "food", "grocery", "swiggy",
        "zomato", "cafe", "pizza", "burger",
        "coffee", "bakery", "dinner", "lunch"
    ],

    "Travel": [
        "uber", "ola", "petrol", "fuel",
        "bus", "train", "metro", "flight",
        "taxi", "transport"
    ],

    "Shopping": [
        "amazon", "flipkart", "clothes",
        "shopping", "shoes", "fashion",
        "accessories", "electronics"
    ],

    "Bills": [
        "electricity", "water", "internet",
        "mobile", "recharge", "wifi",
        "telephone", "gas", "bill"
    ],

    "Health": [
        "medical", "medicine", "hospital",
        "doctor", "pharmacy", "health",
        "clinic", "checkup"
    ],

    "Entertainment": [
        "movie", "netflix", "spotify",
        "game", "gaming", "concert",
        "subscription", "ott"
    ],

    "Education": [
        "course", "books", "college",
        "school", "education", "tuition",
        "exam", "training"
    ],

    "Personal": [
        "salon", "haircut", "skincare",
        "personal", "gym", "beauty"
    ]
}


# ==========================================
# DATABASE CONNECTION
# ==========================================

def get_db():

    conn = sqlite3.connect(DB_PATH)

    conn.row_factory = sqlite3.Row

    conn.execute("PRAGMA foreign_keys = ON")

    return conn


# ==========================================
# DATABASE INITIALIZATION
# ==========================================

def init_db():

    with get_db() as conn:

        conn.execute("""
            CREATE TABLE IF NOT EXISTS expenses (

                id INTEGER PRIMARY KEY AUTOINCREMENT,

                description TEXT NOT NULL,

                amount REAL NOT NULL CHECK(amount > 0),

                category TEXT NOT NULL,

                expense_date TEXT NOT NULL,

                created_at TEXT DEFAULT CURRENT_TIMESTAMP

            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS settings (

                id INTEGER PRIMARY KEY CHECK(id = 1),

                monthly_budget REAL NOT NULL DEFAULT 20000

            )
        """)

        conn.execute("""
            INSERT OR IGNORE INTO settings
            (id, monthly_budget)
            VALUES (1, 20000)
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_expense_date
            ON expenses(expense_date)
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_expense_category
            ON expenses(category)
        """)


# ==========================================
# AUTOMATIC CATEGORY DETECTION
# ==========================================

def categorize(description):

    text = description.lower()

    for category, keywords in CATEGORIES.items():

        if any(word in text for word in keywords):

            return category

    return "Other"


# ==========================================
# DATE VALIDATION
# ==========================================

def valid_date(value):

    try:

        datetime.strptime(value, "%Y-%m-%d")

        return True

    except (ValueError, TypeError):

        return False


# ==========================================
# HOME PAGE
# ==========================================

@app.route("/")
def home():

    return render_template("index.html")


# ==========================================
# GET /api/expenses
# POST /api/expenses
# ==========================================

@app.route("/api/expenses", methods=["GET", "POST"])
def expenses():

    if request.method == "POST":

        data = request.get_json(silent=True) or {}

        description = str(
            data.get("description") or ""
        ).strip()

        try:

            amount = float(data.get("amount", 0))

        except (TypeError, ValueError):

            return jsonify(error="Enter a valid amount."), 400

        expense_date = (
            data.get("expense_date")
            or date.today().isoformat()
        )

        if not description:

            return jsonify(
                error="Description is required."
            ), 400

        if len(description) > 150:

            return jsonify(
                error="Description cannot exceed 150 characters."
            ), 400

        if amount <= 0 or amount != amount or amount == float("inf"):

            return jsonify(
                error="Amount must be greater than zero."
            ), 400

        if not valid_date(expense_date):

            return jsonify(
                error="Enter a valid expense date."
            ), 400

        category = categorize(description)

        with get_db() as conn:

            cursor = conn.execute("""

                INSERT INTO expenses
                (description, amount, category, expense_date)

                VALUES (?, ?, ?, ?)

            """, (
                description,
                round(amount, 2),
                category,
                expense_date
            ))

            expense_id = cursor.lastrowid

        return jsonify(
            message="Expense added successfully.",
            id=expense_id,
            category=category
        ), 201

    # GET EXPENSES

    search = request.args.get("search", "").strip()

    category = request.args.get("category", "").strip()

    start_date = request.args.get("from", "").strip()

    end_date = request.args.get("to", "").strip()

    query = "SELECT * FROM expenses WHERE 1=1"

    params = []

    if search:

        query += """
            AND (
                description LIKE ?
                OR category LIKE ?
            )
        """

        params.extend([
            f"%{search}%",
            f"%{search}%"
        ])

    if category:

        query += " AND category = ?"

        params.append(category)

    if start_date:

        if not valid_date(start_date):

            return jsonify(error="Invalid start date."), 400

        query += " AND expense_date >= ?"

        params.append(start_date)

    if end_date:

        if not valid_date(end_date):

            return jsonify(error="Invalid end date."), 400

        query += " AND expense_date <= ?"

        params.append(end_date)

    query += " ORDER BY expense_date DESC, id DESC"

    with get_db() as conn:

        rows = conn.execute(
            query,
            params
        ).fetchall()

    return jsonify([dict(row) for row in rows])


# ==========================================
# UPDATE EXPENSE
# PUT /api/expenses/<id>
# ==========================================

@app.route("/api/expenses/<int:expense_id>", methods=["PUT"])
def update_expense(expense_id):

    data = request.get_json(silent=True) or {}

    description = str(
        data.get("description") or ""
    ).strip()

    try:

        amount = float(data.get("amount", 0))

    except (TypeError, ValueError):

        return jsonify(error="Invalid amount."), 400

    expense_date = data.get("expense_date")

    if not description or len(description) > 150:

        return jsonify(error="Enter a valid description."), 400

    if amount <= 0 or amount != amount or amount == float("inf"):

        return jsonify(error="Invalid expense amount."), 400

    if not valid_date(expense_date):

        return jsonify(error="Invalid date."), 400

    category = categorize(description)

    with get_db() as conn:

        cursor = conn.execute("""

            UPDATE expenses

            SET description = ?,
                amount = ?,
                category = ?,
                expense_date = ?

            WHERE id = ?

        """, (
            description,
            round(amount, 2),
            category,
            expense_date,
            expense_id
        ))

        if cursor.rowcount == 0:

            return jsonify(error="Expense not found."), 404

    return jsonify(
        message="Expense updated successfully.",
        category=category
    )


# ==========================================
# DELETE EXPENSE
# DELETE /api/expenses/<id>
# ==========================================

@app.route("/api/expenses/<int:expense_id>", methods=["DELETE"])
def delete_expense(expense_id):

    with get_db() as conn:

        cursor = conn.execute(
            "DELETE FROM expenses WHERE id = ?",
            (expense_id,)
        )

        if cursor.rowcount == 0:

            return jsonify(
                error="Expense not found."
            ), 404

    return jsonify(
        message="Expense deleted successfully."
    )


# ==========================================
# MONTHLY SUMMARY
# GET /api/summary
# ==========================================

@app.route("/api/summary")
def summary():

    today = date.today()

    month_start = today.replace(day=1).isoformat()

    month_end = today.isoformat()

    days_in_month = calendar.monthrange(
        today.year,
        today.month
    )[1]

    with get_db() as conn:

        # Total spending

        total = conn.execute("""

            SELECT COALESCE(SUM(amount), 0)

            FROM expenses

            WHERE expense_date >= ?
            AND expense_date <= ?

        """, (
            month_start,
            month_end
        )).fetchone()[0]


        # Category totals

        categories = conn.execute("""

            SELECT
                category,
                ROUND(SUM(amount), 2) AS total

            FROM expenses

            WHERE expense_date >= ?
            AND expense_date <= ?

            GROUP BY category

            ORDER BY total DESC

        """, (
            month_start,
            month_end
        )).fetchall()


        # Distinct spending days

        days_recorded = conn.execute("""

            SELECT COUNT(DISTINCT expense_date)

            FROM expenses

            WHERE expense_date >= ?
            AND expense_date <= ?

        """, (
            month_start,
            month_end
        )).fetchone()[0]


        # Monthly budget

        budget = conn.execute("""

            SELECT monthly_budget

            FROM settings

            WHERE id = 1

        """).fetchone()[0]


    daily_average = total / max(days_recorded, 1)

    prediction = daily_average * days_in_month

    remaining = budget - total

    budget_percentage = (
        (total / budget) * 100
        if budget > 0 else 0
    )

    highest = dict(categories[0]) if categories else None

    return jsonify(

        month_total=round(total, 2),

        prediction=round(prediction, 2),

        daily_average=round(daily_average, 2),

        total_transactions=sum(
            1 for _ in categories
        ) if False else None,

        days_recorded=days_recorded,

        categories=[dict(row) for row in categories],

        monthly_budget=round(budget, 2),

        budget_remaining=round(remaining, 2),

        budget_percentage=round(budget_percentage, 2),

        highest_category=highest,

        budget_exceeded=total > budget

    )


# ==========================================
# UPDATE MONTHLY BUDGET
# PUT /api/budget
# ==========================================

@app.route("/api/budget", methods=["GET", "PUT"])
def budget():

    if request.method == "PUT":

        data = request.get_json(silent=True) or {}

        try:

            amount = float(data.get("amount", 0))

        except (TypeError, ValueError):

            return jsonify(error="Invalid budget amount."), 400

        if amount <= 0 or amount != amount or amount == float("inf"):

            return jsonify(
                error="Budget must be greater than zero."
            ), 400

        with get_db() as conn:

            conn.execute("""

                UPDATE settings

                SET monthly_budget = ?

                WHERE id = 1

            """, (round(amount, 2),))

        return jsonify(
            message="Monthly budget updated.",
            monthly_budget=round(amount, 2)
        )

    with get_db() as conn:

        row = conn.execute("""

            SELECT monthly_budget

            FROM settings

            WHERE id = 1

        """).fetchone()

    return jsonify(monthly_budget=row["monthly_budget"])


# ==========================================
# DAILY SPENDING ANALYTICS
# GET /api/daily-summary
# ==========================================

@app.route("/api/daily-summary")
def daily_summary():

    today = date.today()

    month = request.args.get("month", today.month, type=int)

    year = request.args.get("year", today.year, type=int)

    if not 1 <= month <= 12 or not 1 <= year <= 9999:

        return jsonify(error="Invalid month or year."), 400

    month_start = date(year, month, 1)

    last_day = calendar.monthrange(year, month)[1]

    month_end = date(year, month, last_day)

    with get_db() as conn:

        rows = conn.execute("""

            SELECT
                expense_date,
                COUNT(*) AS transactions,
                SUM(amount) AS total

            FROM expenses

            WHERE expense_date >= ?
            AND expense_date <= ?

            GROUP BY expense_date

            ORDER BY expense_date

        """, (
            month_start.isoformat(),
            month_end.isoformat()
        )).fetchall()

    return jsonify({

        "month": month,

        "year": year,

        "days": [dict(row) for row in rows]

    })


# ==========================================
# MONTHLY ANALYTICS
# GET /api/monthly-summary
# ==========================================

@app.route("/api/monthly-summary")
def monthly_summary():

    today = date.today()

    with get_db() as conn:

        rows = conn.execute("""

            SELECT

                substr(expense_date, 1, 7) AS month,

                ROUND(SUM(amount), 2) AS total,

                COUNT(*) AS transactions

            FROM expenses

            GROUP BY substr(expense_date, 1, 7)

            ORDER BY month DESC

            LIMIT 12

        """).fetchall()

    return jsonify([dict(row) for row in rows])


# ==========================================
# SMART SPENDING INSIGHTS
# GET /api/insights
# ==========================================

@app.route("/api/insights")
def insights():

    today = date.today()

    month_start = today.replace(day=1).isoformat()

    with get_db() as conn:

        # Current month category analysis

        categories = conn.execute("""

            SELECT
                category,
                SUM(amount) AS total

            FROM expenses

            WHERE expense_date >= ?
            AND expense_date <= ?

            GROUP BY category

            ORDER BY total DESC

        """, (
            month_start,
            today.isoformat()
        )).fetchall()


        # Previous month total

        first_current = today.replace(day=1)

        last_previous = first_current - timedelta(days=1)

        previous_start = last_previous.replace(day=1).isoformat()

        previous_end = last_previous.isoformat()

        previous_total = conn.execute("""

            SELECT COALESCE(SUM(amount), 0)

            FROM expenses

            WHERE expense_date >= ?
            AND expense_date <= ?

        """, (
            previous_start,
            previous_end
        )).fetchone()[0]


        current_total = sum(
            float(row["total"]) for row in categories
        )

    highest = dict(categories[0]) if categories else None

    difference = current_total - previous_total

    if previous_total > 0:

        change_percentage = (
            difference / previous_total
        ) * 100

    else:

        change_percentage = 0

    return jsonify({

        "highest_category": highest,

        "current_month_total": round(current_total, 2),

        "previous_month_total": round(previous_total, 2),

        "monthly_change": round(change_percentage, 2),

        "spending_increased": difference > 0

    })


# ==========================================
# APPLICATION START
# ==========================================

# Initialize database whenever the application starts
init_db()


if __name__ == "__main__":
    app.run(debug=True)