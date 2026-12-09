// ==========================================
// SMART EXPENSE INTELLIGENCE - APP.JS
// ==========================================

const form = document.getElementById("expenseForm");
const dateInput = document.getElementById("expenseDate");

const money = value =>
    "₹" + Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

let allExpenses = [];
let dashboardSummary = {};
let monthlyBudget = 20000;

// Local date (avoids UTC date issues)
function getLocalDate() {
    const date = new Date();
    const offset = date.getTimezoneOffset();

    return new Date(date.getTime() - offset * 60000)
        .toISOString()
        .slice(0, 10);
}

dateInput.value = getLocalDate();


// ==========================================
// SAFE HTML
// ==========================================

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}


// ==========================================
// NOTIFICATION
// ==========================================

function showMessage(message, type = "success") {

    const box = document.getElementById("message");

    if (!box) {
        console.log(message);
        return;
    }

    box.textContent = message;
    box.className = `message ${type}`;

    setTimeout(() => {
        box.textContent = "";
        box.className = "message";
    }, 3500);
}


// ==========================================
// API REQUEST HANDLER
// ==========================================

async function apiRequest(url, options = {}) {

    const response = await fetch(url, options);

    let result;

    try {
        result = await response.json();
    } catch {
        result = {};
    }

    if (!response.ok) {
        throw new Error(result.error || "Something went wrong.");
    }

    return result;
}


// ==========================================
// LOAD DASHBOARD
// ==========================================

async function loadDashboard() {

    try {

        const [expenses, summary] = await Promise.all([
            apiRequest("/api/expenses"),
            apiRequest("/api/summary")
        ]);

        allExpenses = expenses;
            dashboardSummary = summary;

// Always synchronize budget with SQLite
        monthlyBudget = Number(summary.monthly_budget) || 20000;

updateDashboard(summary);
        updateCategoryAnalytics(summary);
        updateSmartInsights(summary);

        populateCategoryFilter(expenses);
        renderExpenses(expenses);
        updateBudget(summary);

    } catch (error) {

        console.error("Dashboard error:", error);

        showMessage(
            "Unable to load dashboard: " + error.message,
            "error"
        );
    }
}


// ==========================================
// DASHBOARD STATISTICS
// ==========================================

function updateDashboard(summary) {

    const monthTotal = Number(summary.month_total || 0);
    const prediction = Number(summary.prediction || 0);

    setText("monthTotal", money(monthTotal));
    setText("prediction", money(prediction));

    const today = getLocalDate();

    const currentMonthExpenses = allExpenses.filter(item =>
        String(item.expense_date).startsWith(today.slice(0, 7))
    );

    const days = new Set(
        currentMonthExpenses.map(item => item.expense_date)
    ).size;

    const average = days > 0 ? monthTotal / days : 0;

    setText("averageDaily", money(average));
    setText("totalTransactions", allExpenses.length);

    const highest = [...(summary.categories || [])]
        .sort((a, b) => Number(b.total) - Number(a.total))[0];

    setText(
        "topCategory",
        highest ? highest.category : "No data"
    );

    setText(
        "topCategoryAmount",
        highest ? money(highest.total) : money(0)
    );
}

function setText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


// ==========================================
// CATEGORY ANALYTICS
// ==========================================

function updateCategoryAnalytics(summary) {

    const categoryBox = document.getElementById("categorySummary");

    if (!categoryBox) return;

    const categories = summary.categories || [];

    if (!categories.length) {

        categoryBox.innerHTML =
            "<p>No expenses recorded this month.</p>";

        return;
    }

    const max = Math.max(
        ...categories.map(item => Number(item.total))
    );

    const total = categories.reduce(
        (sum, item) => sum + Number(item.total),
        0
    );

    categoryBox.innerHTML = categories
        .sort((a, b) => Number(b.total) - Number(a.total))
        .map(item => {

            const amount = Number(item.total);

            const percentage = total > 0
                ? (amount / total) * 100
                : 0;

            const width = max > 0
                ? (amount / max) * 100
                : 0;

            return `
                <div class="category-row">

                    <div class="category-heading">

                        <span>${escapeHtml(item.category)}</span>

                        <strong>${money(amount)}</strong>

                    </div>

                    <div class="track">

                        <div class="fill"
                             style="width:${width}%">
                        </div>

                    </div>

                    <small>${percentage.toFixed(1)}% of spending</small>

                </div>
            `;

        }).join("");
}


// ==========================================
// SMART INSIGHTS
// ==========================================

function updateSmartInsights(summary) {

    const box = document.getElementById("smartInsights");

    if (!box) return;

    const categories = summary.categories || [];

    if (!categories.length) {

        box.innerHTML = `
            <p>Add expenses to receive smart insights.</p>
        `;

        return;
    }

    const highest = [...categories].sort(
        (a, b) => Number(b.total) - Number(a.total)
    )[0];

    const total = Number(summary.month_total || 0);

    const percentage = total > 0
        ? (Number(highest.total) / total) * 100
        : 0;

    box.innerHTML = `
        <div class="insight-card">

            <h3>Highest Spending Category</h3>

            <h2>${escapeHtml(highest.category)}</h2>

            <p>
                You spent ${money(highest.total)}
                on this category.
            </p>

            <p>
                This represents ${percentage.toFixed(1)}%
                of your monthly expenses.
            </p>

        </div>

        <div class="insight-card">

            <h3>Monthly Spending</h3>

            <h2>${money(total)}</h2>

            <p>
                Keep monitoring your expenses
                to improve your savings.
            </p>

        </div>
    `;
}


// ==========================================
// CATEGORY FILTER
// ==========================================

function populateCategoryFilter(expenses) {

    const filter = document.getElementById("categoryFilter");

    if (!filter) return;

    const previousValue = filter.value;

    const categories = [
        ...new Set(expenses.map(item => item.category))
    ].sort();

    filter.innerHTML = `
        <option value="">All Categories</option>

        ${categories.map(category => `
            <option value="${escapeHtml(category)}">
                ${escapeHtml(category)}
            </option>
        `).join("")}
    `;

    filter.value = previousValue;
}


// ==========================================
// SEARCH AND FILTER
// ==========================================

function filterExpenses() {

    let filtered = [...allExpenses];

    const search = (
        document.getElementById("expenseSearch")?.value || ""
    ).toLowerCase().trim();

    const category =
        document.getElementById("categoryFilter")?.value || "";

    const dateFilter =
        document.getElementById("dateFilter")?.value || "";

    const sort =
        document.getElementById("sortFilter")?.value || "newest";

    // Search
    if (search) {

        filtered = filtered.filter(item =>
            String(item.description).toLowerCase().includes(search) ||
            String(item.category).toLowerCase().includes(search)
        );
    }

    // Category
    if (category) {

        filtered = filtered.filter(item =>
            item.category === category
        );
    }

    // Date filtering
    const today = getLocalDate();

    if (dateFilter === "today") {

        filtered = filtered.filter(item =>
            item.expense_date === today
        );

    } else if (dateFilter === "week") {

        const start = new Date();
        start.setDate(start.getDate() - 6);

        const startDate = formatDate(start);

        filtered = filtered.filter(item =>
            item.expense_date >= startDate &&
            item.expense_date <= today
        );

    } else if (dateFilter === "month") {

        const month = today.slice(0, 7);

        filtered = filtered.filter(item =>
            item.expense_date.startsWith(month)
        );
    }

    // Custom date range
    const from = document.getElementById("dateFrom")?.value;
    const to = document.getElementById("dateTo")?.value;

    if (from) {
        filtered = filtered.filter(item =>
            item.expense_date >= from
        );
    }

    if (to) {
        filtered = filtered.filter(item =>
            item.expense_date <= to
        );
    }

    // Sorting
    if (sort === "newest") {

        filtered.sort((a, b) =>
            b.expense_date.localeCompare(a.expense_date)
        );

    } else if (sort === "oldest") {

        filtered.sort((a, b) =>
            a.expense_date.localeCompare(b.expense_date)
        );

    } else if (sort === "highest") {

        filtered.sort((a, b) =>
            Number(b.amount) - Number(a.amount)
        );

    } else if (sort === "lowest") {

        filtered.sort((a, b) =>
            Number(a.amount) - Number(b.amount)
        );
    }

    renderExpenses(filtered);
}

function formatDate(date) {

    const offset = date.getTimezoneOffset();

    return new Date(date.getTime() - offset * 60000)
        .toISOString()
        .slice(0, 10);
}


// ==========================================
// RENDER EXPENSE TABLE
// ==========================================

function renderExpenses(expenses) {

    const rows = document.getElementById("expenseRows");

    if (!rows) return;

    if (!expenses.length) {

        rows.innerHTML = `
            <tr>
                <td colspan="5">
                    No matching expenses found.
                </td>
            </tr>
        `;

        return;
    }

    rows.innerHTML = expenses.map(item => `

        <tr>

            <td>${escapeHtml(item.description)}</td>

            <td>
                <span class="category-badge">
                    ${escapeHtml(item.category)}
                </span>
            </td>

            <td>${escapeHtml(item.expense_date)}</td>

            <td>${money(item.amount)}</td>

            <td>
                <button
                    class="delete-btn"
                    onclick="deleteExpense(${Number(item.id)})">
                    Delete
                </button>
            </td>

        </tr>

    `).join("");
}


// ==========================================
// DELETE EXPENSE
// Requires DELETE /api/expenses/<id>
// ==========================================

async function deleteExpense(id) {

    if (!id || !confirm("Are you sure you want to delete this expense?")) {
        return;
    }

    try {

        await apiRequest(`/api/expenses/${id}`, {
            method: "DELETE"
        });

        showMessage("Expense deleted successfully.");

        await loadDashboard();

    } catch (error) {

        showMessage(error.message, "error");
    }
}


// ==========================================
// ADD EXPENSE
// ==========================================

form.addEventListener("submit", async event => {

    event.preventDefault();

    const description =
        document.getElementById("description").value.trim();

    const amount =
        Number(document.getElementById("amount").value);

    const expenseDate = dateInput.value;

    if (!description) {

        showMessage("Please enter an expense description.", "error");
        return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {

        showMessage("Enter a valid amount greater than zero.", "error");
        return;
    }

    if (!expenseDate) {

        showMessage("Please select an expense date.", "error");
        return;
    }

    try {

        const result = await apiRequest("/api/expenses", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                description,
                amount,
                expense_date: expenseDate
            })

        });

        showMessage(
            `Expense added under ${result.category}.`
        );

        form.reset();

        dateInput.value = getLocalDate();

        await loadDashboard();

    } catch (error) {

        showMessage(error.message, "error");
    }
});


// ==========================================
// MONTHLY BUDGET
// ==========================================

function updateBudget(summary) {

    const spent = Number(summary.month_total || 0);

    const remaining = monthlyBudget - spent;

    const percentage = monthlyBudget > 0
        ? Math.min((spent / monthlyBudget) * 100, 100)
        : 0;

    setText("monthlyBudget", money(monthlyBudget));

    setText("budgetSpent", money(spent));

    setText("budgetRemaining", money(remaining));

    setText("budgetPercentage", percentage.toFixed(1) + "%");

    const bar = document.getElementById("budgetProgress");

    if (bar) {
        bar.style.width = percentage + "%";
    }

    if (remaining < 0) {

        setText(
            "budgetStatus",
            "Warning! You have exceeded your monthly budget."
        );

    } else {

        setText(
            "budgetStatus",
            "You are within your monthly budget."
        );
    }
}


// Change budget
async function changeBudget() {

    const value = prompt(
        "Enter your monthly budget:",
        monthlyBudget
    );

    if (value === null) return;

    const budget = Number(value);

    if (!Number.isFinite(budget) || budget <= 0) {
        showMessage("Enter a valid budget.", "error");
        return;
    }

    try {

        const result = await apiRequest("/api/budget", {

            method: "PUT",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                amount: budget
            })

        });

        // Update frontend value
        monthlyBudget = Number(result.monthly_budget);

        // Refresh dashboard
        await loadDashboard();

        showMessage("Monthly budget updated successfully.");

    } catch (error) {

        showMessage(error.message, "error");
    }
}


// ==========================================
// EXPORT EXPENSES TO CSV
// ==========================================

function exportExpenses() {

    if (!allExpenses.length) {

        showMessage("No expenses available to export.", "error");
        return;
    }

    const headers = [
        "Description",
        "Category",
        "Date",
        "Amount"
    ];

    const csvRows = [
        headers.join(","),

        ...allExpenses.map(item => [

            `"${String(item.description || "").replace(/"/g, '""')}"`,

            `"${String(item.category || "").replace(/"/g, '""')}"`,

            item.expense_date,

            Number(item.amount)

        ].join(","))
    ];

    const blob = new Blob(
        [csvRows.join("\n")],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = "expense-report.csv";

    link.click();

    URL.revokeObjectURL(url);

    showMessage("Expense report downloaded.");
}


// ==========================================
// RESET FILTERS
// ==========================================

function resetFilters() {

    [
        "expenseSearch",
        "categoryFilter",
        "dateFilter",
        "sortFilter",
        "dateFrom",
        "dateTo"
    ].forEach(id => {

        const element = document.getElementById(id);

        if (element) {
            element.value = "";
        }

    });

    const sort = document.getElementById("sortFilter");

    if (sort) {
        sort.value = "newest";
    }

    renderExpenses(allExpenses);
}


// ==========================================
// EVENT LISTENERS
// ==========================================

[
    "expenseSearch",
    "categoryFilter",
    "dateFilter",
    "sortFilter",
    "dateFrom",
    "dateTo"
].forEach(id => {

    const element = document.getElementById(id);

    if (element) {
        element.addEventListener("input", filterExpenses);
        element.addEventListener("change", filterExpenses);
    }

});


// ==========================================
// INITIALIZE APPLICATION
// ==========================================

loadDashboard();

