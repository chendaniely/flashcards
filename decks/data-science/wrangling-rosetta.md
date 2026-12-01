---
deck: Data wrangling Rosetta
sides: [Task, pandas, dplyr, SQL, Tags]
key: Task
tags: Tags
directions:
  - Task>pandas,dplyr,SQL
  - pandas>Task,dplyr,SQL
  - dplyr>Task,pandas,SQL
  - SQL>Task,pandas,dplyr
---
Task: Keep the rows that match a condition: Adelie penguins heavier than 4,000 g

pandas:
```python
penguins[(penguins["species"] == "Adelie") & (penguins["body_mass_g"] > 4000)]
```

dplyr:
```r
penguins |> filter(species == "Adelie", body_mass_g > 4000)
```

SQL:
```sql
SELECT *
FROM penguins
WHERE species = 'Adelie' AND body_mass_g > 4000;
```

Tags: rows filter

---
Task: Keep some columns: species, island and body mass

pandas:
```python
penguins[["species", "island", "body_mass_g"]]
```

dplyr:
```r
penguins |> select(species, island, body_mass_g)
```

SQL:
```sql
SELECT species, island, body_mass_g
FROM penguins;
```

Tags: columns select

---
Task: Add a column: body mass in kilograms

pandas:
```python
penguins.assign(body_mass_kg=penguins["body_mass_g"] / 1000)
```

dplyr:
```r
penguins |> mutate(body_mass_kg = body_mass_g / 1000)
```

SQL:
```sql
SELECT *, body_mass_g / 1000.0 AS body_mass_kg
FROM penguins;
```

Tags: columns mutate

---
Task: Sort the rows: heaviest first, missing masses last

pandas:
```python
penguins.sort_values("body_mass_g", ascending=False, kind="stable")
```

dplyr:
```r
penguins |> arrange(desc(body_mass_g))
```

SQL:
```sql
SELECT *
FROM penguins
ORDER BY body_mass_g DESC NULLS LAST;
```

Tags: rows sorting

---
Task: Count the rows in each group: penguins per species

pandas:
```python
penguins.groupby("species").size().reset_index(name="n")
```

dplyr:
```r
penguins |> count(species)
```

SQL:
```sql
SELECT species, COUNT(*) AS n
FROM penguins
GROUP BY species
ORDER BY species;
```

Tags: grouping counting

---
Task: Summarise each group: mean body mass per species, skipping missing values

pandas:
```python
penguins.groupby("species", as_index=False).agg(mean_mass=("body_mass_g", "mean"))
```

dplyr:
```r
penguins |>
  group_by(species) |>
  summarise(mean_mass = mean(body_mass_g, na.rm = TRUE))
```

SQL:
```sql
SELECT species, AVG(body_mass_g) AS mean_mass
FROM penguins
GROUP BY species
ORDER BY species;
```

Tags: grouping summarising

---
Task: Join two tables: add each island's area from `islands`, keeping every penguin

pandas:
```python
penguins.merge(islands, on="island", how="left")
```

dplyr:
```r
penguins |> left_join(islands, by = join_by(island))
```

SQL:
```sql
SELECT p.*, i.area_km2
FROM penguins AS p
LEFT JOIN islands AS i ON p.island = i.island;
```

Tags: joins

---
Task: Drop the rows with a missing body mass

pandas:
```python
penguins.dropna(subset=["body_mass_g"])
```

dplyr:
```r
penguins |> filter(!is.na(body_mass_g))
```

SQL:
```sql
SELECT *
FROM penguins
WHERE body_mass_g IS NOT NULL;
```

Tags: rows missing-values

---
Task: List the distinct combinations: each species and island seen together

pandas:
```python
penguins[["species", "island"]].drop_duplicates()
```

dplyr:
```r
penguins |> distinct(species, island)
```

SQL:
```sql
SELECT DISTINCT species, island
FROM penguins;
```

Tags: rows distinct

---
