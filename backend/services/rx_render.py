"""Printable HTML for a digital prescription. The one format used for print, PDF and sharing."""
from html import escape


def _e(value) -> str:
    """Escape user text for HTML, keeping line breaks."""
    return escape(str(value or "")).replace("\n", "<br>")


def _timing(med: dict) -> str:
    pattern = "-".join("1" if med.get(k) else "0" for k in ("morning", "afternoon", "night"))
    if med.get("sos"):
        return "SOS (when needed)" if pattern == "0-0-0" else f"{pattern} + SOS"
    return pattern


def _section(title: str, text: str) -> str:
    return f"<h3>{title}</h3><p>{_e(text)}</p>" if text else ""


def _row(number: int, med: dict) -> str:
    stopped = med.get("stopped_on")
    note = (f"<div class='stop'>STOPPED {_e(stopped)}: {_e(med.get('stop_reason'))}</div>" if stopped else "")
    return (
        f"<tr class='{'stopped' if stopped else ''}'><td>{number}</td>"
        f"<td><b class='name'>{_e(med['name'])}</b><br><small>{_e(med.get('instructions'))}</small>{note}</td>"
        f"<td>{_e(med.get('dosage'))}</td><td>{_timing(med)}</td><td>{int(med['duration_days'])} days</td></tr>"
    )


def render_html(rx: dict) -> str:
    tpl, doctor, patient = rx["template"], rx["doctor"], rx["patient"]
    accent = tpl.get("accent_color", "#0D9488")  # validated #RRGGBB
    size = tpl.get("paper_size", "A4")
    cancelled = rx.get("status") == "cancelled"

    rows = "".join(_row(i, m) for i, m in enumerate(rx["medicines"], 1))
    sign_image = (f"<img src='{escape(rx['signature'])}' alt='Signature'>" if rx.get("signature")
                  else "<p>______________________</p>")

    vitals = ""
    if tpl.get("show_vitals", True):
        labels = (("blood_pressure", "BP"), ("pulse", "Pulse"), ("temperature", "Temp"),
                  ("weight", "Weight"), ("spo2", "SpO2"))
        items = [f"<span><b>{label}:</b> {_e(rx['vitals'].get(key))}</span>"
                 for key, label in labels if rx["vitals"].get(key)]
        if items:
            vitals = f"<div class='vitals'>{''.join(items)}</div>"

    patient_bits = [f"<b>{_e(patient.get('name'))}</b>", _e(patient.get("patient_id"))]
    if patient.get("age"):
        patient_bits.append(f"{_e(patient['age'])} yrs")
    if patient.get("gender"):
        patient_bits.append(_e(patient["gender"]))

    banner = (f"<div class='cancelled'>CANCELLED — {_e(rx.get('cancel_reason'))}</div>" if cancelled else "")

    return f"""<!doctype html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prescription {_e(rx['rx_number'])}</title>
<style>
  @page {{ size: {size}; margin: 12mm; }}
  body {{ font-family: Arial, "Noto Sans", sans-serif; color: #1e293b; font-size: 13px; margin: 0; padding: 12px; }}
  header {{ display: flex; justify-content: space-between; gap: 16px; border-bottom: 3px solid {accent}; padding-bottom: 10px; }}
  h1 {{ color: {accent}; margin: 0 0 4px; font-size: 20px; }}
  h3 {{ color: {accent}; margin: 14px 0 4px; font-size: 13px; text-transform: uppercase; }}
  p {{ margin: 0; line-height: 1.5; }}
  .right {{ text-align: right; }}
  .patient {{ display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 10px 0; border-bottom: 1px solid #cbd5e1; }}
  .vitals {{ display: flex; flex-wrap: wrap; gap: 16px; padding-top: 8px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 4px; }}
  th, td {{ border: 1px solid #cbd5e1; padding: 6px; text-align: left; vertical-align: top; }}
  th {{ background: #f1f5f9; }}
  tr {{ page-break-inside: avoid; }}
  .rx {{ font-size: 26px; color: {accent}; margin-top: 12px; }}
  .sign {{ margin-top: 32px; text-align: right; page-break-inside: avoid; }}
  .sign img {{ max-height: 70px; max-width: 220px; }}
  tr.stopped td {{ background: #fef2f2; }}
  tr.stopped .name {{ text-decoration: line-through; }}
  .stop {{ color: #b91c1c; font-weight: bold; font-size: 11px; margin-top: 3px; }}
  footer {{ margin-top: 20px; border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: 11px; color: #64748b; }}
  .cancelled {{ margin: 10px 0; padding: 8px; border: 2px solid #dc2626; color: #dc2626; font-weight: bold; text-align: center; }}
</style></head><body>
<header>
  <div><h1>{_e(tpl.get('clinic_name') or doctor.get('name'))}</h1>
    <p>{_e(tpl.get('clinic_address'))}</p><p>{_e(tpl.get('clinic_phone'))}</p></div>
  <div class="right"><p><b>Dr. {_e(doctor.get('name'))}</b></p>
    <p>{_e(tpl.get('qualification'))}</p><p>{_e(doctor.get('specialization'))}</p>
    <p>Reg. No: {_e(tpl.get('registration_number'))}</p></div>
</header>
{f"<p style='text-align:center;padding-top:6px'>{_e(tpl['header_note'])}</p>" if tpl.get('header_note') else ""}
{banner}
<div class="patient"><p>{' &nbsp;|&nbsp; '.join(patient_bits)}</p>
  <p class="right">{_e(rx['rx_number'])}<br>{rx['issued_on']}</p></div>
{vitals}
{_section("Complaints", rx.get("complaints"))}
{_section("Diagnosis", rx.get("diagnosis"))}
{_section("Allergies", rx.get("allergies"))}
<div class="rx">&#8478;</div>
<table><thead><tr><th>#</th><th>Medicine</th><th>Dose</th><th>Morning-Noon-Night</th><th>Duration</th></tr></thead>
<tbody>{rows}</tbody></table>
{_section("Tests advised", rx.get("tests"))}
{_section("Advice", rx.get("advice"))}
{_section("Follow-up", rx.get("follow_up_date"))}
<div class="sign">{sign_image}<p>Dr. {_e(doctor.get('name'))}</p></div>
<footer><p>{_e(tpl.get('footer_note'))}</p>
  <p>Generated by MediSync. Verify with prescription number {_e(rx['rx_number'])}.</p></footer>
</body></html>"""
