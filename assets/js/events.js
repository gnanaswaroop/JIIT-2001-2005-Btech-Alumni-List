(function () {
    var page = document.querySelector('[data-events]');
    if (!page) return;

    var events = Array.from(page.querySelectorAll('[data-event-start]')).map(function (item) {
        return { item: item, start: item.dataset.eventStart, end: item.dataset.eventEnd };
    });
    // India time decides when today changes; UTC is only used for date arithmetic
    // so a visitor's timezone cannot move a day.
    var indiaDate = new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata' });
    function indiaToday() {
        var fields = {};
        indiaDate.formatToParts(new Date()).forEach(function (part) { fields[part.type] = part.value; });
        return fields.year + '-' + fields.month + '-' + fields.day;
    }
    var today = indiaToday();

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
    page.querySelectorAll('[data-events-section]').forEach(function (section) {
        section.hidden = section.dataset.eventsSection === 'all';
    });

    function moveToToday() {
        today = indiaToday();
        splitLists();
    }
    // A tab left open overnight catches up when it is looked at again.
    document.addEventListener('visibilitychange', function () {
        if (document.hidden || indiaToday() === today) return;
        moveToToday();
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
    armMidnight();
})();
