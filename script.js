document.addEventListener('DOMContentLoaded', () => {

    // ── DOM refs ───────────────────────────────────────────────────────────
    const form              = document.getElementById('transaction-form');
    const inputName         = document.getElementById('item-name');
    const inputAmount       = document.getElementById('item-amount');
    const inputCategory     = document.getElementById('item-category');

    // Overview
    const overviewListEl    = document.getElementById('overview-tx-list');
    const txCountBadge      = document.getElementById('tx-count-badge');
    const totalBalanceEl    = document.getElementById('total-balance');
    const txCountStatEl     = document.getElementById('tx-count-stat');
    const biggestExpenseEl  = document.getElementById('biggest-expense');
    const biggestNameEl     = document.getElementById('biggest-name');
    const topCategoryEl     = document.getElementById('top-category');
    const topCategoryAmtEl  = document.getElementById('top-category-amount');
    const chartLegendEl     = document.getElementById('chart-legend');
    const ctx               = document.getElementById('spendingChart').getContext('2d');

    // Transactions page
    const txPageListEl      = document.getElementById('tx-page-list');
    const txPageCountEl     = document.getElementById('tx-page-count');
    const txPageTotalEl     = document.getElementById('tx-page-total');
    const txFilterCat       = document.getElementById('tx-filter-cat');
    const txSort            = document.getElementById('tx-sort');

    // Shared
    const dateEl            = document.getElementById('current-date');
    const pageTitleEl       = document.getElementById('page-title');
    const toastEl           = document.getElementById('toast');

    // Nav
    const navItems          = document.querySelectorAll('.nav-item[data-view]');
    const views             = document.querySelectorAll('.view');

    // ── State ──────────────────────────────────────────────────────────────
    let transactions = JSON.parse(localStorage.getItem('transactions')) || [];
    let currentView  = 'overview';

    // ── Date ───────────────────────────────────────────────────────────────
    dateEl.textContent = new Date().toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric'
    });

    // ── Category config ────────────────────────────────────────────────────
    const CAT = {
        Food:      { cls: 'food',      color: '#ff9f0a' },
        Transport: { cls: 'transport', color: '#30d158' },
        Fun:       { cls: 'fun',       color: '#5e5ce6' },
    };

    // ── Chart ──────────────────────────────────────────────────────────────
    const chart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Food', 'Transport', 'Fun'],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: ['#ff9f0a', '#30d158', '#5e5ce6'],
                borderWidth: 0,
                hoverOffset: 6,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: { label: c => ` $${c.parsed.toFixed(2)}` },
                    padding: 10,
                    cornerRadius: 8,
                    titleFont: { size: 12, weight: '600', family: 'Inter' },
                    bodyFont:  { size: 12, family: 'Inter' },
                    backgroundColor: '#1c1c1e',
                    titleColor: '#ffffff',
                    bodyColor: 'rgba(255,255,255,0.7)',
                }
            }
        }
    });

    // ══════════════════════════════════════════════════════════════════════
    // VIEW SWITCHING
    // ══════════════════════════════════════════════════════════════════════
    function switchView(viewName) {
        currentView = viewName;

        // Toggle nav active state
        navItems.forEach(a => {
            a.classList.toggle('active', a.dataset.view === viewName);
        });

        // Toggle view visibility
        views.forEach(v => {
            const matches = v.id === `view-${viewName}`;
            v.classList.toggle('view-hidden', !matches);
            if (matches) {
                // Re-trigger animation
                v.style.animation = 'none';
                v.offsetHeight; // reflow
                v.style.animation = '';
            }
        });

        // Update page title
        const titles = { overview: 'Overview', transactions: 'Transactions' };
        pageTitleEl.textContent = titles[viewName] || viewName;

        // Render the newly visible view
        if (viewName === 'transactions') renderTxPage();
    }

    navItems.forEach(a => {
        a.addEventListener('click', e => {
            e.preventDefault();
            switchView(a.dataset.view);
        });
    });

    // ══════════════════════════════════════════════════════════════════════
    // MASTER UPDATE
    // ══════════════════════════════════════════════════════════════════════
    function updateAll() {
        renderOverviewList();
        updateMetrics();
        updateChart();
        if (currentView === 'transactions') renderTxPage();
        save();
    }

    // ══════════════════════════════════════════════════════════════════════
    // OVERVIEW — recent mini list (last 5)
    // ══════════════════════════════════════════════════════════════════════
    function renderOverviewList() {
        overviewListEl.innerHTML = '';
        txCountBadge.textContent = transactions.length;

        if (transactions.length === 0) {
            overviewListEl.innerHTML = `
                <div class="tx-empty">
                    <strong>No transactions yet</strong>
                    Add one using the form above
                </div>`;
            return;
        }

        // Show newest 5
        const recent = [...transactions].reverse().slice(0, 5);
        recent.forEach((tx, ri) => {
            const realIdx = transactions.length - 1 - ri;
            overviewListEl.appendChild(buildTxItem(tx, realIdx, false));
        });
    }

    // ══════════════════════════════════════════════════════════════════════
    // TRANSACTIONS PAGE — full list with filter + sort
    // ══════════════════════════════════════════════════════════════════════
    function renderTxPage() {
        txPageListEl.innerHTML = '';

        const filterCat = txFilterCat.value;
        const sortBy    = txSort.value;

        // Filter
        let list = transactions.map((tx, i) => ({ ...tx, _origIdx: i }));
        if (filterCat !== 'all') {
            list = list.filter(tx => tx.category === filterCat);
        }

        // Sort
        switch (sortBy) {
            case 'oldest':
                // already in insertion order (oldest first by default reversed above)
                break;
            case 'newest':
                list = list.reverse();
                break;
            case 'highest':
                list.sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount));
                break;
            case 'lowest':
                list.sort((a, b) => parseFloat(a.amount) - parseFloat(b.amount));
                break;
            default:
                list = list.reverse();
        }

        // Update header stats for filtered set
        const filteredTotal = list.reduce((s, tx) => s + parseFloat(tx.amount), 0);
        txPageCountEl.textContent  = list.length;
        txPageTotalEl.textContent  = `$${filteredTotal.toFixed(2)} total`;

        if (list.length === 0) {
            txPageListEl.innerHTML = `
                <div class="tx-empty">
                    <strong>No transactions found</strong>
                    ${filterCat !== 'all' ? `Try a different category filter` : `Add your first transaction from Overview`}
                </div>`;
            return;
        }

        list.forEach((tx, displayIdx) => {
            txPageListEl.appendChild(buildTxItem(tx, tx._origIdx, true, displayIdx + 1));
        });
    }

    // ── Filter / sort change handlers ──────────────────────────────────────
    txFilterCat.addEventListener('change', renderTxPage);
    txSort.addEventListener('change', renderTxPage);

    // ══════════════════════════════════════════════════════════════════════
    // SHARED — build a single tx-item element
    // ══════════════════════════════════════════════════════════════════════
    function buildTxItem(tx, realIdx, showDate = false, rowNum = null) {
        const cat  = CAT[tx.category] || { cls: '', color: '#8e8e93' };
        const el   = document.createElement('div');
        el.className = 'tx-item';

        // Format stored date if available
        let dateChip = '';
        if (showDate && tx.date) {
            const d = new Date(tx.date);
            const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            dateChip = `<span class="tx-date">${label}</span>`;
        }

        const indexLabel = rowNum !== null
            ? `<span class="tx-index">${rowNum}</span>`
            : '';

        el.innerHTML = `
            <div class="tx-left">
                ${indexLabel}
                <div class="tx-dot ${cat.cls}"></div>
                <div class="tx-info">
                    <span class="tx-name">${esc(tx.name)}</span>
                    <span class="tx-category">${tx.category}</span>
                </div>
            </div>
            <div class="tx-right">
                ${dateChip}
                <span class="tx-amount">$${parseFloat(tx.amount).toFixed(2)}</span>
                <button class="tx-del" aria-label="Delete" data-idx="${realIdx}">
                    <svg viewBox="0 0 16 16" fill="none">
                        <path d="M4 4l8 8M12 4l-8 8" stroke-width="1.6" stroke-linecap="round"/>
                    </svg>
                </button>
            </div>`;

        el.querySelector('.tx-del').addEventListener('click', () => {
            const name = transactions[realIdx]?.name || 'Item';
            transactions.splice(realIdx, 1);
            updateAll();
            toast(`"${name}" removed`);
        });

        return el;
    }

    // ══════════════════════════════════════════════════════════════════════
    // METRICS
    // ══════════════════════════════════════════════════════════════════════
    function updateMetrics() {
        const total = transactions.reduce((s, t) => s + parseFloat(t.amount), 0);
        totalBalanceEl.textContent = `$${total.toFixed(2)}`;

        const count = transactions.length;
        txCountStatEl.textContent = `${count} transaction${count !== 1 ? 's' : ''}`;

        if (count === 0) {
            biggestExpenseEl.textContent = '—';
            biggestNameEl.textContent    = 'No data';
            topCategoryEl.textContent    = '—';
            topCategoryAmtEl.textContent = '$0.00 total';
            return;
        }

        const biggest = transactions.reduce((a, b) =>
            parseFloat(a.amount) >= parseFloat(b.amount) ? a : b);
        biggestExpenseEl.textContent = `$${parseFloat(biggest.amount).toFixed(2)}`;
        biggestNameEl.textContent    = biggest.name;

        const catTotals = { Food: 0, Transport: 0, Fun: 0 };
        transactions.forEach(t => {
            if (catTotals[t.category] !== undefined)
                catTotals[t.category] += parseFloat(t.amount);
        });
        const topCat = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
        topCategoryEl.textContent    = topCat[0];
        topCategoryAmtEl.textContent = `$${topCat[1].toFixed(2)} total`;
    }

    // ══════════════════════════════════════════════════════════════════════
    // CHART
    // ══════════════════════════════════════════════════════════════════════
    function updateChart() {
        const totals = { Food: 0, Transport: 0, Fun: 0 };
        transactions.forEach(t => {
            if (totals[t.category] !== undefined)
                totals[t.category] += parseFloat(t.amount);
        });

        const vals    = [totals.Food, totals.Transport, totals.Fun];
        const colors  = ['#ff9f0a', '#30d158', '#5e5ce6'];
        const labels  = ['Food', 'Transport', 'Fun'];
        const grand   = vals.reduce((a, b) => a + b, 0);

        chart.data.datasets[0].data = vals;
        chart.update('active');

        chartLegendEl.innerHTML = labels.map((lbl, i) => {
            const pct = grand > 0 ? (vals[i] / grand) * 100 : 0;
            return `
                <div class="legend-item">
                    <div class="legend-left">
                        <div class="legend-dot" style="background:${colors[i]}"></div>
                        <span class="legend-name">${lbl}</span>
                    </div>
                    <div class="legend-bar-wrap">
                        <div class="legend-bar" style="width:${pct.toFixed(1)}%;background:${colors[i]}"></div>
                    </div>
                    <span class="legend-val">$${vals[i].toFixed(2)}</span>
                </div>`;
        }).join('');
    }

    // ══════════════════════════════════════════════════════════════════════
    // FORM SUBMIT
    // ══════════════════════════════════════════════════════════════════════
    form.addEventListener('submit', e => {
        e.preventDefault();

        const name     = inputName.value.trim();
        const amount   = parseFloat(inputAmount.value);
        const category = inputCategory.value;

        if (!name || isNaN(amount) || amount <= 0 || !category) {
            toast('Please fill all fields correctly.');
            return;
        }

        transactions.push({
            name,
            amount,
            category,
            date: new Date().toISOString(),   // store timestamp
        });

        updateAll();
        form.reset();
        toast(`"${name}" added — $${amount.toFixed(2)}`);
    });

    // ══════════════════════════════════════════════════════════════════════
    // HELPERS
    // ══════════════════════════════════════════════════════════════════════
    let _toastTimer;
    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(_toastTimer);
        _toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
    }

    function save() {
        localStorage.setItem('transactions', JSON.stringify(transactions));
    }

    function esc(s) {
        return String(s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // ── Init ───────────────────────────────────────────────────────────────
    updateAll();
});
