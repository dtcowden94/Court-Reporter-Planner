// Court Reporter Calendar Add-on

var COLOR = {
  JOB:        CalendarApp.EventColor.CYAN,
  TRANSCRIPT: CalendarApp.EventColor.RED,
  INVOICE:    CalendarApp.EventColor.YELLOW
};

// ── Card shown when the add-on opens ──────────────────────────────────────────

function onHomepage(e)         { return buildHomeCard(); }
function onCalendarHomepage(e) { return buildHomeCard(); }

function buildHomeCard() {
  var card = CardService.newCardBuilder()
    .setName('CourtReporterPlanner')
    .setHeader(CardService.newCardHeader().setTitle('Court Reporter Planner'));

  // ── Job details section ────────────────────────────────────────────────────
  var jobSection = CardService.newCardSection().setHeader('Deposition / Hearing');

  jobSection.addWidget(CardService.newTextInput()
    .setFieldName('caseName').setTitle('Case Name *').setHint('Smith v. Jones'));
  jobSection.addWidget(CardService.newTextInput()
    .setFieldName('attorney').setTitle('Attorney *'));
  jobSection.addWidget(CardService.newTextInput()
    .setFieldName('firm').setTitle('Law Firm'));
  jobSection.addWidget(CardService.newTextInput()
    .setFieldName('witness').setTitle('Witness / Deponent'));
  jobSection.addWidget(CardService.newDateTimePicker()
    .setFieldName('jobDateTime').setTitle('Job Date & Time *'));
  jobSection.addWidget(CardService.newTextInput()
    .setFieldName('durationHours').setTitle('Duration (hours)').setValue('2'));
  jobSection.addWidget(CardService.newTextInput()
    .setFieldName('location').setTitle('Location / Address'));
  jobSection.addWidget(CardService.newTextInput()
    .setFieldName('notes').setTitle('Notes').setMultiline(true));

  // ── Transcript section ─────────────────────────────────────────────────────
  var txSection = CardService.newCardSection().setHeader('Transcript Due Date');
  txSection.addWidget(CardService.newDatePicker()
    .setFieldName('transcriptDue').setTitle('Transcript Due (optional)'));

  // ── Invoice section ────────────────────────────────────────────────────────
  var invSection = CardService.newCardSection().setHeader('Invoice / Payment');
  invSection.addWidget(CardService.newDatePicker()
    .setFieldName('invoiceDue').setTitle('Invoice Due Date (optional)'));
  invSection.addWidget(CardService.newTextInput()
    .setFieldName('invoiceAmount').setTitle('Invoice Amount').setHint('e.g. $450.00'));

  // ── Submit button ──────────────────────────────────────────────────────────
  var action = CardService.newAction().setFunctionName('handleSave');
  var submitSection = CardService.newCardSection();
  submitSection.addWidget(CardService.newTextButton()
    .setText('Add to Google Calendar')
    .setOnClickAction(action)
    .setTextButtonStyle(CardService.TextButtonStyle.FILLED));

  card.addSection(jobSection);
  card.addSection(txSection);
  card.addSection(invSection);
  card.addSection(submitSection);

  return card.build();
}

// ── Handle form submission ─────────────────────────────────────────────────────

function handleSave(e) {
  var f = e.commonEventObject.formInputs;

  var caseName = getField(f, 'caseName');
  var attorney = getField(f, 'attorney');

  if (!caseName || !attorney) {
    return notify('Please fill in Case Name and Attorney.');
  }

  var jobMs = f['jobDateTime'] && f['jobDateTime']['dateTimeInput']
    ? f['jobDateTime']['dateTimeInput']['msSinceEpoch']
    : null;

  if (!jobMs) {
    return notify('Please set the Job Date & Time.');
  }

  var cal      = CalendarApp.getDefaultCalendar();
  var caseTag  = '[' + caseName + ']';
  var jobStart = new Date(jobMs);
  var hours    = parseFloat(getField(f, 'durationHours') || '2') || 2;
  var jobEnd   = new Date(jobStart.getTime() + hours * 3600000);

  // Deposition event
  var desc = [
    'Case: '     + caseName,
    'Attorney: ' + attorney,
    'Firm: '     + getField(f, 'firm'),
    'Witness: '  + getField(f, 'witness'),
    'Notes: '    + getField(f, 'notes')
  ].join('\n');

  var jobEvent = cal.createEvent(
    caseTag + ' DEPOSITION – ' + attorney,
    jobStart, jobEnd,
    { location: getField(f, 'location'), description: desc }
  );
  jobEvent.setColor(COLOR.JOB);
  jobEvent.addPopupReminder(24 * 60); // 1 day before

  var msgs = ['Deposition event added.'];

  // Transcript due
  var txMs = f['transcriptDue'] && f['transcriptDue']['dateInput']
    ? f['transcriptDue']['dateInput']['msSinceEpoch'] : null;
  if (txMs) {
    var txDate = new Date(txMs);
    var txEvent = cal.createAllDayEvent(
      caseTag + ' TRANSCRIPT DUE – ' + attorney, txDate,
      { description: 'Transcript due.\n' + desc }
    );
    txEvent.setColor(COLOR.TRANSCRIPT);
    txEvent.addPopupReminder(3 * 24 * 60); // 3 days before
    msgs.push('Transcript due date added.');
  }

  // Invoice due — default to 10 business days after job if not specified
  var invMs = f['invoiceDue'] && f['invoiceDue']['dateInput']
    ? f['invoiceDue']['dateInput']['msSinceEpoch'] : null;
  if (!invMs) invMs = addBusinessDays(jobStart, 10).getTime();
  if (invMs) {
    var invDate = new Date(invMs);
    var amt     = getField(f, 'invoiceAmount');
    var invEvent = cal.createAllDayEvent(
      caseTag + ' INVOICE DUE – ' + attorney, invDate,
      { description: 'Invoice due' + (amt ? ': ' + amt : '') + '\n' + desc }
    );
    invEvent.setColor(COLOR.INVOICE);
    invEvent.addPopupReminder(3 * 24 * 60);
    msgs.push('Invoice due date added.');
  }

  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(msgs.join(' ')))
    .setNavigation(CardService.newNavigation().pushCard(buildSuccessCard(msgs, caseName)))
    .build();
}

function buildSuccessCard(msgs, caseName) {
  var card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Events Added'));
  var section = CardService.newCardSection();
  msgs.forEach(function(m) {
    section.addWidget(CardService.newTextParagraph().setText('✓ ' + m));
  });
  section.addWidget(CardService.newTextParagraph()
    .setText('\nSearch your calendar for <b>[' + caseName + ']</b> to see all events for this case.'));

  var backAction = CardService.newAction().setFunctionName('goHome');
  section.addWidget(CardService.newTextButton()
    .setText('Add Another Job')
    .setOnClickAction(backAction));

  card.addSection(section);
  return card.build();
}

function goHome(e) {
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().popToRoot())
    .build();
}

function notify(msg) {
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(msg))
    .build();
}

function addBusinessDays(date, days) {
  var result = new Date(date);
  var added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    var dow = result.getDay();
    if (dow !== 0 && dow !== 6) added++; // skip Saturday (6) and Sunday (0)
  }
  return result;
}

function getField(formInputs, name) {
  if (!formInputs[name]) return '';
  return (formInputs[name]['stringInputs'] && formInputs[name]['stringInputs']['value'])
    ? formInputs[name]['stringInputs']['value'][0]
    : '';
}
