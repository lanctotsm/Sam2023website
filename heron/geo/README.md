# U.S. state lookup data

`us-ipv4-states.bin` maps public IPv4 ranges to a U.S. state or the District of Columbia. Heron uses it only on the admin traffic dashboard, after the request address has already been resolved to a country. The address itself is not stored.

The ranges are extracted from the [DB-IP City Lite](https://db-ip.com/db/lite.php) database, which is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribution belongs on `/admin/traffic`:

> IP Geolocation by DB-IP

Rebuild the file after a monthly DB-IP release:

```bash
node scripts/build-us-state-db.mjs
```

The binary format is `HUS1`, a little-endian range count, then records of start IPv4, end IPv4, and a two-letter state code.
