---
id: UC-09
title: Review wheel reports
actor: operator
supporting: [vendor]
mvp: no
status: prototype+gap
gaps: [G5, G14]
depends: [UC-14]
---
Goal: see revenue, prize frequency, win rate, unfulfilled prizes and the vendor fee for a period.
Trigger: weekly review, settlement date.
Pre: spins exist for the period.
Post: dashboard and CSV export that match the settlement report (UC-14).

Not MVP. The settlement export (UC-14) is the only report in MVP.

## Main
1. Operator selects period and model in the panel. [prototype: experience/manage/ | gap: G5]
2. Panel shows spins, total at spin price, total actually paid (as reported by the platform), discounts as the difference, unfulfilled prizes, prize frequency vs configured chances, value win rate, jackpots. [prototype: totals at price only]
3. Panel shows the vendor fee and, after the pilot, uplift vs a control group. [gap: G5, G14]
4. Operator exports CSV. [prototype]

## Exceptions
- E1 (from step 2) Large period: `GET /spins` returns one unpaged list, no aggregates. [gap: G14]

## Acceptance
```gherkin
Feature: UC-09 Review wheel reports

@UC-09 @main @gap
Scenario: Main. Period report
  Given 120 spins in November at price 50, 20 of them paid 25 and 3 prizes unfulfilled
  When the operator opens the November report
  Then totals at price and paid are shown, with discounts as the difference
  And 3 unfulfilled prizes are shown
  And the vendor fee equals f times total paid

@UC-09 @E1 @gap
Scenario: E1. Large period
  Given 100000 spins in the period
  When the operator opens the report
  Then totals come from aggregates and the spin list is paged
```
