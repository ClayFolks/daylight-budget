import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as sun from "./src/sun";
import { loadData } from "./src/api";

const C = { night: "#0f1b3d", twilight: "#3b4a8c", gold: "#f2a541", day: "#ffd86b", sun: "#ff8a3d", bg: "#0b1022", card: "#141b33", ink: "#eef0f7", muted: "#a2a9c0", line: "#253055" };
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];

export default function App() {
  const [db, setDb] = useState(null);
  const [cityId, setCityId] = useState("washington-d-c");
  const [picking, setPicking] = useState(false);
  const [settings, setSettings] = useState({ start: "09:00", end: "17:00", commute: 30, workdays: [1, 2, 3, 4, 5] });

  useEffect(function () { loadData().then(setDb); }, []);

  const city = db ? db.cities.find(function (c) { return c.id === cityId; }) || db.cities[0] : null;
  const view = useMemo(function () {
    if (!city) return null;
    const today = sun.todayIn(city.timezone);
    const t = sun.sunTimes(today, city.lat, city.lng);
    let week = null;
    try { week = sun.weekBudget(today, city.lat, city.lng, city.timezone, settings, 7); } catch (e) { week = null; }
    return {
      today: today,
      t: t,
      delta: sun.changeSinceYesterday(today, city.lat, city.lng),
      year: sun.yearProfile(Number(today.slice(0, 4)), city.lat, city.lng),
      week: week,
      next: sun.nextEvent(db.events, today),
      tip: sun.pickTip(db.tips, t.dayLength, today)
    };
  }, [city && city.id, settings]);

  if (!db || !view) return <View style={[s.fill, s.center]}><ActivityIndicator color={C.gold} /></View>;
  const t = view.t;
  const tz = city.timezone;
  const headline = t.polar === "night" ? "No sunrise today" : t.polar === "day" ? "Sun never sets" : sun.formatDuration(t.dayLength);

  return (
    <SafeAreaView style={s.fill}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={s.pad}>
        <View style={s.row}>
          <Text style={s.brand}>Daylight <Text style={{ color: C.gold }}>Budget</Text></Text>
          <Text style={s.small}>{db.source === "api" ? "Live API" : "Offline"}</Text>
        </View>
        <Pressable style={s.cityBtn} onPress={function () { setPicking(true); }} accessibilityRole="button">
          <Text style={s.cityText}>{city.name}, {city.country}  ▾</Text>
        </Pressable>

        <View style={s.hero}>
          <Text style={s.small}>{view.today}</Text>
          <Text style={s.big}>{headline}</Text>
          <Text style={s.heroText}>{t.polar ? "Polar " + t.polar + " at this latitude." : "of daylight · " + sun.formatClock(t.sunrise, tz) + " to " + sun.formatClock(t.sunset, tz)}</Text>
          <Text style={s.pill}>{sun.formatDelta(view.delta)} vs yesterday{view.next ? "  ·  " + view.next.name + " in " + view.next.daysAway + "d" : ""}</Text>
          <Timeline t={t} tz={tz} />
        </View>

        <Text style={s.h2}>Today’s light</Text>
        <View style={s.times}>
          {[["Dawn", t.dawn], ["Sunrise", t.sunrise], ["Golden ends", t.goldenMorningEnd], ["Solar noon", t.solarNoon], ["Golden starts", t.goldenEveningStart], ["Sunset", t.sunset], ["Dusk", t.dusk]].map(function (r) {
            return <View key={r[0]} style={s.time}><Text style={s.small}>{r[0]}</Text><Text style={s.timeVal}>{sun.formatClock(r[1], tz)}</Text></View>;
          })}
        </View>

        <Text style={s.h2}>Your daylight budget</Text>
        <View style={s.card}>
          <View style={s.row}>
            <Field label="Start" value={settings.start} onChange={function (v) { setSettings(Object.assign({}, settings, { start: v })); }} />
            <Field label="End" value={settings.end} onChange={function (v) { setSettings(Object.assign({}, settings, { end: v })); }} />
            <Field label="Commute" value={String(settings.commute)} keyboard="number-pad" onChange={function (v) { setSettings(Object.assign({}, settings, { commute: Number(v) || 0 })); }} />
          </View>
          <View style={[s.row, { marginTop: 10 }]}>
            {DAYS.map(function (d, i) {
              const on = settings.workdays.indexOf(i) !== -1;
              return (
                <Pressable key={i} style={[s.day, on && s.dayOn]} onPress={function () {
                  const set = new Set(settings.workdays);
                  if (set.has(i)) set.delete(i); else set.add(i);
                  setSettings(Object.assign({}, settings, { workdays: Array.from(set).sort() }));
                }}><Text style={[s.dayText, on && { color: C.night }]}>{d}</Text></Pressable>
              );
            })}
          </View>
          {view.week ? (
            <View>
              <Text style={s.budgetBig}>{sun.formatDuration(view.week.workdayFree)}</Text>
              <Text style={s.small}>free daylight on workdays in the next 7 days</Text>
              <Text style={s.verdict}>{view.week.verdict}</Text>
              <View style={s.week}>
                {view.week.days.map(function (d) {
                  const h = Math.max(4, (d.daylight / 1440) * 110);
                  const fill = d.daylight ? (d.free / d.daylight) * h : 0;
                  return (
                    <View key={d.date} style={s.col}>
                      <View style={[s.stack, { height: h }]}><View style={[s.stackFill, { height: fill }]} /></View>
                      <Text style={s.small}>{DAYS[d.weekday]}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : <Text style={s.small}>Enter times as HH:MM.</Text>}
        </View>

        <Text style={s.h2}>Day length in {view.today.slice(0, 4)}</Text>
        <YearBars year={view.year} today={view.today} />

        {view.tip ? <View style={[s.card, { marginTop: 16 }]}><Text style={s.tipTitle}>{view.tip.title}</Text><Text style={s.body}>{view.tip.text}</Text></View> : null}
      </ScrollView>

      <Modal visible={picking} animationType="slide" onRequestClose={function () { setPicking(false); }}>
        <CityPicker cities={db.cities} onPick={function (id) { setCityId(id); setPicking(false); }} />
      </Modal>
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, keyboard }) {
  return (
    <View style={{ flex: 1, marginRight: 8 }}>
      <Text style={s.small}>{label}</Text>
      <TextInput style={s.input} value={value} onChangeText={onChange} keyboardType={keyboard || "numbers-and-punctuation"} />
    </View>
  );
}

function Timeline({ t, tz }) {
  const p = function (d) { return d ? (sun.minutesInZone(d, tz) / 1440) * 100 : null; };
  const segs = [];
  if (t.polar === "day") segs.push([0, 100, C.day]);
  else if (!t.polar) {
    if (t.dawn) segs.push([p(t.dawn), p(t.sunrise), C.twilight]);
    segs.push([p(t.sunrise), p(t.sunset), C.day]);
    if (t.goldenMorningEnd) segs.push([p(t.sunrise), p(t.goldenMorningEnd), C.gold]);
    if (t.goldenEveningStart) segs.push([p(t.goldenEveningStart), p(t.sunset), C.gold]);
    if (t.dusk) segs.push([p(t.sunset), p(t.dusk), C.twilight]);
  }
  return (
    <View style={s.track}>
      {segs.filter(function (x) { return x[1] > x[0]; }).map(function (x, i) {
        return <View key={i} style={{ position: "absolute", top: 0, bottom: 0, left: x[0] + "%", width: x[1] - x[0] + "%", backgroundColor: x[2] }} />;
      })}
      <View style={{ position: "absolute", top: 0, bottom: 0, width: 3, backgroundColor: "#fff", left: (sun.minutesInZone(new Date(), tz) / 1440) * 100 + "%" }} />
    </View>
  );
}

function YearBars({ year, today }) {
  const weekly = year.days.filter(function (_, i) { return i % 7 === 0; });
  const max = 1440;
  return (
    <View style={[s.card, { flexDirection: "row", alignItems: "flex-end", height: 140 }]}>
      {weekly.map(function (d) {
        const isNow = d.date <= today && today < sun.addDays(d.date, 7);
        return <View key={d.date} style={{ flex: 1, marginHorizontal: 0.5, height: Math.max(2, (d.minutes / max) * 110), backgroundColor: isNow ? C.sun : C.gold, opacity: isNow ? 1 : 0.6, borderRadius: 2 }} />;
      })}
    </View>
  );
}

function CityPicker({ cities, onPick }) {
  const [q, setQ] = useState("");
  return (
    <SafeAreaView style={s.fill}>
      <View style={s.pad}>
        <TextInput style={s.input} placeholder="Search cities" placeholderTextColor={C.muted} value={q} onChangeText={setQ} autoFocus />
      </View>
      <FlatList
        data={sun.searchCities(cities, q)}
        keyExtractor={function (c) { return c.id; }}
        renderItem={function ({ item }) {
          return (
            <Pressable style={s.cityRow} onPress={function () { onPick(item.id); }}>
              <Text style={s.cityText}>{item.name}</Text>
              <Text style={s.small}>{item.country} · {sun.formatDuration(sun.dayLength(sun.todayIn(item.timezone), item.lat, item.lng))} today</Text>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  center: { alignItems: "center", justifyContent: "center" },
  pad: { padding: 18, paddingBottom: 48 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { color: C.ink, fontSize: 20, fontWeight: "800" },
  small: { color: C.muted, fontSize: 12 },
  cityBtn: { marginTop: 12, backgroundColor: C.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.line },
  cityText: { color: C.ink, fontSize: 16, fontWeight: "700" },
  hero: { marginTop: 14, backgroundColor: "#2c3e86", borderRadius: 20, padding: 20 },
  big: { color: "#fff", fontSize: 44, fontWeight: "800", marginTop: 4 },
  heroText: { color: "#fff", fontSize: 15, opacity: 0.9 },
  pill: { color: "#fff", marginTop: 10, fontSize: 13, opacity: 0.9 },
  track: { height: 22, borderRadius: 11, overflow: "hidden", backgroundColor: C.night, marginTop: 16 },
  h2: { color: C.ink, fontSize: 17, fontWeight: "700", marginTop: 22, marginBottom: 10 },
  times: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  time: { width: "33.33%", padding: 4 },
  timeVal: { color: C.ink, fontSize: 18, fontWeight: "700", backgroundColor: C.card, borderRadius: 10, padding: 8, marginTop: 2, overflow: "hidden" },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.line },
  input: { backgroundColor: C.bg, color: C.ink, borderRadius: 10, borderWidth: 1, borderColor: C.line, padding: 10, marginTop: 4 },
  day: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: C.gold, borderColor: C.gold },
  dayText: { color: C.ink, fontWeight: "700" },
  budgetBig: { color: C.gold, fontSize: 34, fontWeight: "800", marginTop: 14 },
  verdict: { color: C.ink, marginTop: 8, fontWeight: "600" },
  week: { flexDirection: "row", alignItems: "flex-end", height: 140, marginTop: 12 },
  col: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  stack: { width: 28, borderRadius: 8, backgroundColor: "#2a3560", overflow: "hidden", justifyContent: "flex-end" },
  stackFill: { backgroundColor: C.sun },
  tipTitle: { color: C.gold, fontSize: 16, fontWeight: "700", marginBottom: 4 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  cityRow: { paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }
});
