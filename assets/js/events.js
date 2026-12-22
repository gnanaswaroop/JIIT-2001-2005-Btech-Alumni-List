(function () {
    var page = document.querySelector('[data-events]');
    if (!page) return;

    var calendar = page.querySelector('[data-events-calendar]');
    var heading = calendar.querySelector('[data-events-month]');
    var grid = calendar.querySelector('[data-events-days]');
    var note = calendar.querySelector('[data-events-selection]');
    var events = Array.from(page.querySelectorAll('[data-event-start]')).map(function (item) {
        return { item: item, start: item.dataset.eventStart, end: item.dataset.eventEnd,
            title: item.querySelector('h3').textContent };
    });
    var monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    var dayLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

    function dateKey(date) { return date.toISOString().slice(0, 10); }
    // Calendar entries are date-only. India time decides when today changes;
    // UTC is only used for calendar arithmetic so visitor timezone can't shift a day.
    var indiaDate = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata' });
    function indiaToday() {
        var fields = {};
        indiaDate.formatToParts(new Date()).forEach(function (part) { fields[part.type] = part.value; });
        return fields.year + '-' + fields.month + '-' + fields.day;
    }
    var today = indiaToday();
    function moveToToday() {
        var showingToday = dateKey(current).slice(0, 7) === today.slice(0, 7);
        today = indiaToday();
        if (showingToday) current = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 1));
        splitLists();
        render();
    }
    var current = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 1));
    var selected = '';

    function updateList(label, entries) {
        var list = page.querySelector('[data-events-list="' + label + '"]');
        var empty = page.querySelector('[data-events-empty="' + label + '"]');
        entries.forEach(function (event) { list.appendChild(event.item); });
        list.hidden = !entries.length;
        empty.hidden = !!entries.length;
    }
    // Without scripts the page is one dated list. Here it is split by today, so
    // an older deploy never shows a finished event as upcoming.
    events.sort(function (a, b) { return a.start.localeCompare(b.start); });
    function splitLists() {
        updateList('upcoming', events.filter(function (event) { return event.end >= today; }));
        updateList('past', events.filter(function (event) { return event.end < today; }).reverse());
    }
    splitLists();
    // A tab left open overnight catches up when it is looked at again.
    document.addEventListener('visibilitychange', function () {
        if (document.hidden || indiaToday() === today) return;
        moveToToday();
    });
    page.querySelectorAll('[data-events-section]').forEach(function (section) {
        section.hidden = section.dataset.eventsSection === 'all';
    });
    // A page left in the foreground never fires visibilitychange, so a timer
    // looks at the date. It waits a minute at most: a timer that slept with the
    // computer would otherwise fire hours late.
    var DAY_MS = 86400000;
    var IST_OFFSET_MS = 19800000; // India keeps UTC+5:30 all year, with no daylight saving.
    function armMidnight() {
        var untilMidnight = DAY_MS - ((Date.now() + IST_OFFSET_MS) % DAY_MS);
        setTimeout(function () {
            if (indiaToday() !== today) moveToToday();
            armMidnight();
        }, Math.min(untilMidnight + 1000, 60000));
    }

    function eventsOn(key) {
        return events.filter(function (event) { return event.start <= key && event.end >= key; });
    }
    function showDay(key, date, matches) {
        selected = key;
        grid.querySelectorAll('button').forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.dataset.date === selected));
        });
        note.textContent = '';
        var title = document.createElement('p');
        title.textContent = dayLabel.format(date);
        note.appendChild(title);
        var list = document.createElement('ul');
        matches.forEach(function (event) {
            var entry = document.createElement('li');
            var link = document.createElement('a');
            link.href = '#' + event.item.id;
            link.textContent = event.title;
            entry.appendChild(link);
            list.appendChild(entry);
        });
        note.appendChild(list);
    }
    function render() {
        var year = current.getUTCFullYear();
        var month = current.getUTCMonth();
        var start = (current.getUTCDay() + 6) % 7;
        var length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        var marked = 0;
        heading.textContent = monthLabel.format(current);
        grid.textContent = '';
        selected = '';
        for (var offset = 0; offset < start + length; offset += 7) {
            var row = document.createElement('tr');
            for (var col = 0; col < 7; col++) {
                var cell = document.createElement('td');
                var day = offset + col - start + 1;
                if (day >= 1 && day <= length) {
                    var date = new Date(Date.UTC(year, month, day));
                    var key = dateKey(date);
                    var matches = eventsOn(key);
                    var item = document.createElement(matches.length ? 'button' : 'span');
                    item.className = 'events-day';
                    item.textContent = String(day);
                    if (key === today) item.setAttribute('aria-current', 'date');
                    if (matches.length) {
                        marked++;
                        item.type = 'button';
                        item.dataset.date = key;
                        item.setAttribute('aria-pressed', 'false');
                        item.setAttribute('aria-label', dayLabel.format(date) + ': ' + matches.length + (matches.length === 1 ? ' event' : ' events'));
                    }
                    cell.appendChild(item);
                }
                row.appendChild(cell);
            }
            grid.appendChild(row);
        }
        note.textContent = marked ? 'Select a marked date to see its events.' : 'No events listed for this month.';
    }
    grid.addEventListener('click', function (event) {
        var button = event.target.closest('button[data-date]');
        if (!button) return;
        var key = button.dataset.date;
        if (selected === key) {
            button.setAttribute('aria-pressed', 'false');
            note.textContent = 'Select a marked date to see its events.';
            selected = '';
        } else {
            showDay(key, new Date(key + 'T00:00:00Z'), eventsOn(key));
        }
    });
    calendar.querySelectorAll('[data-events-month-step]').forEach(function (button) {
        button.addEventListener('click', function () {
            current.setUTCMonth(current.getUTCMonth() + Number(button.dataset.eventsMonthStep));
            render();
        });
    });
    render();
    armMidnight();
    calendar.hidden = false;
})();
